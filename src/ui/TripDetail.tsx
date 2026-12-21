import { useEffect, useRef, useState } from 'preact/hooks'
import { namedTrip, shiftDay, trimMembers, tripMode, type Entry, type PhotoKind, type Trip, type TripMode } from '../model/types'
import { deleteEntry, deletePhoto, getTrip, listEntries, saveEntry, saveTrip } from '../store/db'
import { usesFolder } from '../store/backend'
import { upgradeStored } from '../store/upgrade'
import { removeTrip } from '../store/tripOps'
import { exportTrip } from '../store/backup'
import { hasMapData } from '../map/layout'
import { EntryForm } from './EntryForm'
import { MoveForm } from './MoveForm'
import { TripSettings } from './TripSettings'
import { MapView } from './MapView'
import { ShareBar } from './ShareBar'
import { Emblem } from './people'
import { SheetView } from './SheetView'
import { PhotoAlbum } from './PhotoAlbum'
import { addPhotos } from '../photo/add'
import { BackupNotice } from './BackupNotice'
import { SyncBar } from './SyncBar'
import { deleteGuestPhoto, isGuestPhoto, pullGuestPhotos } from '../share/guest'
import { SYNCED } from '../sync/auto'
import { rememberTrip } from './Home'
import { clearDraft, draftKey, hasDraft } from './draft'

type Detail = { kind: 'expense' | 'move'; entry?: Entry } | null

export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function TripDetail(props: { tripId: string; settings?: boolean; go(hash: string): void }) {
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  const [entries, setEntries] = useState<Entry[]>([])
  const [detail, setDetail] = useState<Detail>(null)
  const [formTurn, setFormTurn] = useState(0) // 바뀌면 입력 창을 처음 상태로 다시 연다
  const [sharing, setSharing] = useState(false)
  // 이름을 잇달아 적어도 앞의 이름이 사라지지 않게 가장 최근 값을 들고 있는다
  const latest = useRef<Trip | null>(null)
  const show = (t: Trip | null) => { latest.current = t; setTrip(t) }
  // 저장하는 사이에 읽은 옛 값이 화면을 되돌리지 않도록, 마지막에 시작한 읽기만 쓴다
  const turn = useRef(0)
  const reload = async () => {
    const mine = ++turn.current
    const found = await getTrip(props.tripId)
    let t = found && (await upgradeStored(found))
    // 여행을 새로 열 때 남는 빈칸은 치운다(여는 동안 직접 추가한 칸은 그대로)
    if (t && !latest.current && trimMembers(t.members).length < t.members.length) {
      t = { ...t, members: trimMembers(t.members) }
      await saveTrip(t)
    }
    const es = await listEntries(props.tripId)
    if (mine !== turn.current) return
    show(t ?? null)
    setEntries(es)
  }
  useEffect(() => {
    rememberTrip(props.tripId)
    reload()
    addEventListener(SYNCED, reload) // 다른 기기에서 고친 내용이 들어오면 다시 그린다
    return () => removeEventListener(SYNCED, reload)
  }, [props.tripId])

  // 공유 링크로 받은 사진을 여행을 열 때와 다시 볼 때 가져온다. 오프라인이면 다음에 가져온다
  const shareId = trip?.share?.id
  useEffect(() => {
    if (!shareId) return
    let alive = true
    const pull = () => {
      if (document.visibilityState === 'visible') pullGuestPhotos(props.tripId).then(got => { if (got && alive) reload() }).catch(() => {})
    }
    pull()
    document.addEventListener('visibilitychange', pull)
    return () => { alive = false; document.removeEventListener('visibilitychange', pull) }
  }, [props.tripId, shareId])

  if (trip === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (trip === null) return <main class="page"><p>여행을 찾을 수 없습니다. <a href="#/trips">목록으로</a></p></main>

  const home = `#/trip/${trip.id}/entries`

  if (props.settings) {
    return (
      <main class="page">
        <header class="top"><a href={home} aria-label="돌아가기"><Emblem /></a><div class="title"><h1>{trip.name}</h1></div></header>
        <TripSettings trip={trip} entries={entries}
          onSave={async t => {
            // 당일 여행의 날짜를 바꾸면 그날 지출도 따라간다
            if (trip.startDate === trip.endDate) for (const e of shiftDay(entries, trip.startDate, t.startDate)) await saveEntry(e)
            await saveTrip(t)
            await reload()
            props.go(home)
          }}
          onDeleteTrip={async () => {
            try { await removeTrip(trip); props.go('#/trips') }
            catch (e) { alert('공유 링크를 먼저 지워야 해서 삭제하지 못했어요. ' + (e as Error).message) }
          }}
          onCancel={() => props.go(home)} />
      </main>
    )
  }

  const mode = tripMode(trip)
  const update = async (patch: Partial<Trip>) => {
    const next = { ...(latest.current ?? trip), ...patch }
    turn.current++
    show(next)
    await saveTrip(next)
    reload()
  }
  const uploadPhotos = async (kind: PhotoKind, files: FileList) => {
    const { ids, failed } = await addPhotos(files)
    if (ids.length > 0) await update({ photos: [...(latest.current?.photos ?? []), ...ids.map(id => ({ id, kind }))] })
    return failed
  }
  const removePhoto = async (id: string) => {
    const now = latest.current ?? trip
    const guest = now.photos?.some(p => p.id === id && isGuestPhoto(p, now))
    if (guest) await deleteGuestPhoto(now.share!.id, id, now.share!.token)
    await update({
      photos: (latest.current?.photos ?? []).filter(p => p.id !== id),
      ...(guest ? { removedGuests: [...(latest.current?.removedGuests ?? []), id] } : {}),
    })
    await deletePhoto(id)
  }
  const editingEntry = detail?.entry
  // 닫기만 해서는 쓰던 내용을 버리지 않는다. 저장·삭제하거나 비울 때만 지운다
  const close = () => setDetail(null)
  const draft = detail ? draftKey(trip.id, detail.kind, editingEntry?.id) : undefined
  const forget = () => { if (draft) clearDraft(draft) }
  const save = async (e: Entry) => { await saveEntry(e); forget(); close(); reload() }
  const backup = async () => {
    const file = await exportTrip(trip.id)
    downloadJson(`정산백업-${trip.name}-${new Date().toISOString().slice(0, 10)}.json`, file)
    reload()
  }
  const modeButton = (m: TripMode, label: string) => (
    <button type="button" class={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => update({ mode: m })}>{label}</button>
  )
  const form = {
    trip: namedTrip(trip),
    initial: editingEntry,
    simple: mode === 'simple',
    // 간단 모드는 일시를 묻지 않으므로 마지막 기록 뒤에 붙인다
    at: mode === 'simple' ? entries[entries.length - 1]?.at ?? `${trip.startDate}T12:00` : undefined,
    onSave: save,
    onCancel: close,
    draft,
    onReset: () => { forget(); setFormTurn(n => n + 1) },
    onDelete: editingEntry && (async () => { await deleteEntry(editingEntry.id); forget(); close(); reload() }),
  }

  return (
    <main class="page full">
      <header class="top">
        <a href="#/trips" class="home" aria-label="여행 목록" title="여행 목록"><Emblem /></a>
        <div class="title">
          <h1>{trip.name}</h1>
          <small>{trip.startDate === trip.endDate ? trip.startDate : `${trip.startDate} ~ ${trip.endDate}`}</small>
        </div>
        <div class="mode" role="group" aria-label="입력 모드">{modeButton('simple', '간단')}{modeButton('detail', '상세')}</div>
        <button type="button" class="ghost" aria-expanded={sharing} onClick={() => setSharing(!sharing)}>공유</button>
        <a href={`#/trip/${trip.id}/settings`} aria-label="여행 설정" class="ghost">설정</a>
      </header>
      {sharing && <ShareBar trip={trip} onChange={reload} />}
      <div class={hasMapData(entries) ? 'desk with-map' : 'desk'}>
        <div class="desk-main">
        <SheetView trip={trip} entries={entries}
          onSave={async e => { await saveEntry(e); reload() }}
          onDelete={async e => { await deleteEntry(e.id); clearDraft(draftKey(trip.id, e.move ? 'move' : 'expense', e.id)); reload() }}
          onMembers={members => update({ members })}
          unfinished={{ expense: hasDraft(draftKey(trip.id, 'expense')), move: hasDraft(draftKey(trip.id, 'move')) }}
          onDetail={(e, kind) => setDetail({ kind, entry: e ?? undefined })} />
        {/* 지도 아래에 두면 화면 밖으로 밀려 보이지 않는다 */}
        {usesFolder()
          ? <div class="notice"><span>이 컴퓨터의 settleup\data 폴더에 저장돼요</span><button type="button" onClick={backup}>백업 파일 저장</button></div>
          : <BackupNotice trip={trip} onBackup={backup} />}
        <SyncBar />
        </div>
        <div class="desk-side">
          <MapView trip={trip} entries={entries} />
          <PhotoAlbum entries={entries} photos={trip.photos} onAdd={uploadPhotos} onRemove={removePhoto} />
        </div>
      </div>
      {detail && (
        <div class="drawer-backdrop" onClick={ev => { if (ev.target === ev.currentTarget) close() }}>
          <div class="drawer" role="dialog" aria-label="상세 입력">
            {detail.kind === 'expense' ? <EntryForm key={formTurn} {...form} /> : <MoveForm key={formTurn} {...form} entries={entries} />}
          </div>
        </div>
      )}
    </main>
  )
}
