import { useEffect, useState } from 'preact/hooks'
import { newId, shiftDay, tripMode, type Entry, type Trip, type TripMode } from '../model/types'
import { deleteEntry, getTrip, listEntries, saveEntry, saveTrip } from '../store/db'
import { removeTrip } from '../store/tripOps'
import { exportTrip } from '../store/backup'
import { hasMapData } from '../map/layout'
import { EntryForm } from './EntryForm'
import { MoveForm } from './MoveForm'
import { TripSettings } from './TripSettings'
import { MapView } from './MapView'
import { ShareBar } from './ShareBar'
import { SheetView } from './SheetView'
import { ReceiptGallery } from './ReceiptGallery'
import { BackupNotice } from './BackupNotice'
import { rememberTrip } from './Home'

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
  const [sharing, setSharing] = useState(false)
  const reload = async () => {
    const [t, es] = await Promise.all([getTrip(props.tripId), listEntries(props.tripId)])
    setTrip(t ?? null)
    setEntries(es)
  }
  useEffect(() => { rememberTrip(props.tripId); reload() }, [props.tripId])

  if (trip === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (trip === null) return <main class="page"><p>여행을 찾을 수 없습니다. <a href="#/trips">목록으로</a></p></main>

  const home = `#/trip/${trip.id}/entries`

  if (props.settings) {
    return (
      <main class="page">
        <header class="top"><a href={home} aria-label="돌아가기">←</a><h1>{trip.name}</h1></header>
        <TripSettings trip={trip} entries={entries}
          onSave={async t => {
            // 당일 여행의 날짜를 바꾸면 그날 지출도 따라간다
            if (trip.startDate === trip.endDate) for (const e of shiftDay(entries, trip.startDate, t.startDate)) await saveEntry(e)
            await saveTrip(t)
            await reload()
            props.go(home)
          }}
          onDeleteTrip={async () => {
            try { await removeTrip(trip); props.go('#/') }
            catch (e) { alert('공유 링크를 먼저 지워야 해서 삭제하지 못했어요. ' + (e as Error).message) }
          }}
          onCancel={() => props.go(home)} />
      </main>
    )
  }

  const mode = tripMode(trip)
  const update = async (patch: Partial<Trip>) => { await saveTrip({ ...trip, ...patch }); reload() }
  const close = () => setDetail(null)
  const save = async (e: Entry) => { await saveEntry(e); close(); reload() }
  const editingEntry = detail?.entry
  const backup = async () => {
    const file = await exportTrip(trip.id)
    downloadJson(`정산백업-${trip.name}-${new Date().toISOString().slice(0, 10)}.json`, file)
    reload()
  }
  const modeButton = (m: TripMode, label: string) => (
    <button type="button" class={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => update({ mode: m })}>{label}</button>
  )
  const form = {
    trip,
    initial: editingEntry,
    simple: mode === 'simple',
    // 간단 모드는 일시를 묻지 않으므로 마지막 기록 뒤에 붙인다
    at: mode === 'simple' ? entries[entries.length - 1]?.at ?? `${trip.startDate}T12:00` : undefined,
    onSave: save,
    onCancel: close,
    onDelete: editingEntry && (async () => { await deleteEntry(editingEntry.id); close(); reload() }),
  }

  return (
    <main class="page full">
      <header class="top">
        <a href="#/trips" aria-label="여행 목록">☰</a>
        <h1>{trip.name}</h1>
        <div class="mode" role="group" aria-label="입력 모드">{modeButton('simple', '간단')}{modeButton('detail', '상세')}</div>
        <button type="button" class="ghost" aria-expanded={sharing} onClick={() => setSharing(!sharing)}>공유</button>
        <a href={`#/trip/${trip.id}/settings`} aria-label="여행 설정">⚙️</a>
      </header>
      {sharing && <ShareBar trip={trip} onChange={reload} />}
      <div class={hasMapData(entries) ? 'desk with-map' : 'desk'}>
        <div class="desk-main">
        <SheetView trip={trip} entries={entries}
          onSave={async e => { await saveEntry(e); reload() }}
          onDelete={async e => { await deleteEntry(e.id); reload() }}
          onAddMember={name => update({ members: [...trip.members, { id: newId(), name }] })}
          onDetail={(e, kind) => setDetail({ kind, entry: e ?? undefined })} />
        <ReceiptGallery entries={entries} />
        </div>
        <MapView trip={trip} entries={entries} />
      </div>
      {entries.length > 0 && <BackupNotice trip={trip} onBackup={backup} />}
      {detail && (
        <div class="drawer-backdrop" onClick={ev => { if (ev.target === ev.currentTarget) close() }}>
          <div class="drawer" role="dialog" aria-label="상세 입력">
            {detail.kind === 'expense' ? <EntryForm {...form} /> : <MoveForm {...form} entries={entries} />}
          </div>
        </div>
      )}
    </main>
  )
}
