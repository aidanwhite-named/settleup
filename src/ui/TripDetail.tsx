import { useEffect, useState } from 'preact/hooks'
import type { Entry, Trip } from '../model/types'
import { deleteEntry, getTrip, listEntries, saveEntry, saveTrip } from "../store/db"
import { removeTrip } from "../store/tripOps"
import { exportTrip } from '../store/backup'
import { EntryForm } from './EntryForm'
import { MoveForm } from './MoveForm'
import { EntryList } from './EntryList'
import { SettlementView } from './SettlementView'
import { TripSettings } from './TripSettings'
import { MapView } from './MapView'
import { ShareBar } from './ShareBar'
import { SheetView } from './SheetView'
import { useWide } from './useWide'

type Tab = 'entries' | 'settle' | 'map' | 'settings'
type Mode = { kind: 'list' } | { kind: 'expense'; entry?: Entry } | { kind: 'move'; entry?: Entry }

export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function TripDetail(props: { tripId: string; tab: Tab; go(hash: string): void }) {
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  const [entries, setEntries] = useState<Entry[]>([])
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const wide = useWide()
  const reload = async () => {
    setTrip((await getTrip(props.tripId)) ?? null)
    setEntries(await listEntries(props.tripId))
  }
  useEffect(() => { reload() }, [props.tripId])

  if (trip === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (trip === null) return <main class="page"><p>여행을 찾을 수 없습니다. <a href="#/">목록으로</a></p></main>

  const save = async (e: Entry) => { await saveEntry(e); setMode({ kind: 'list' }); reload() }
  const backup = async () => {
    const file = await exportTrip(trip.id)
    downloadJson(`정산백업-${trip.name}-${new Date().toISOString().slice(0, 10)}.json`, file)
    reload()
  }
  const tabLink = (t: Tab, label: string) => (
    <a class={props.tab === t ? 'tab active' : 'tab'} href={`#/trip/${trip.id}/${t}`}>{label}</a>
  )

  if (wide && props.tab !== 'settings') {
    const close = () => setMode({ kind: 'list' })
    return (
      <main class="page full">
        <header class="top">
          <a href="#/" aria-label="여행 목록">←</a>
          <h1>{trip.name}</h1>
          <a href={`#/trip/${trip.id}/settings`} aria-label="여행 설정">⚙️</a>
        </header>
        <ShareBar trip={trip} onChange={reload} />
        <div class="desk">
          <div class="desk-main">
            <SheetView trip={trip} entries={entries}
              onSave={async e => { await saveEntry(e); reload() }}
              onDelete={async e => { await deleteEntry(e.id); reload() }}
              onDetail={(e, kind) => setMode(kind === 'move' ? { kind: 'move', entry: e ?? undefined } : { kind: 'expense', entry: e ?? undefined })} />
          </div>
          <aside class="desk-side">
            <SettlementView trip={trip} entries={entries} onBackup={backup} />
            <MapView trip={trip} entries={entries} compact />
          </aside>
        </div>
        {mode.kind !== 'list' && (
          <div class="drawer-backdrop" onClick={ev => { if (ev.target === ev.currentTarget) close() }}>
            <div class="drawer" role="dialog" aria-label="상세 입력">
              {mode.kind === 'expense'
                ? <EntryForm trip={trip} initial={mode.entry} onSave={save} onCancel={close} />
                : <MoveForm trip={trip} entries={entries} initial={mode.entry} onSave={save} onCancel={close} />}
            </div>
          </div>
        )}
      </main>
    )
  }

  let body
  if (props.tab === 'settings') {
    body = (
      <TripSettings trip={trip} entries={entries}
        onSave={async t => { await saveTrip(t); props.go(`#/trip/${trip.id}/entries`); reload() }}
        onDeleteTrip={async () => {
          try { await removeTrip(trip); props.go("#/") }
          catch (e) { alert("공유 링크를 먼저 지워야 해서 삭제하지 못했어요. " + (e as Error).message) }
        }}
        onCancel={() => props.go(`#/trip/${trip.id}/entries`)} />
    )
  } else if (props.tab === 'settle') {
    body = <SettlementView trip={trip} entries={entries} onBackup={backup} />
  } else if (props.tab === 'map') {
    body = <MapView trip={trip} entries={entries} />
  } else if (mode.kind === 'expense') {
    body = <EntryForm trip={trip} initial={mode.entry} onSave={save} onCancel={() => setMode({ kind: 'list' })} />
  } else if (mode.kind === 'move') {
    body = <MoveForm trip={trip} entries={entries} initial={mode.entry} onSave={save} onCancel={() => setMode({ kind: 'list' })} />
  } else {
    body = (
      <>
        <EntryList trip={trip} entries={entries}
          onEdit={e => setMode({ kind: e.move ? 'move' : 'expense', entry: e })}
          onDelete={async e => { await deleteEntry(e.id); reload() }} />
        <div class="fab">
          <button class="primary" onClick={() => setMode({ kind: 'expense' })}>+ 지출</button>
          <button class="primary" onClick={() => setMode({ kind: 'move' })}>+ 이동</button>
        </div>
      </>
    )
  }

  return (
    <main class={props.tab === 'map' ? 'page wide' : 'page'}>
      <header class="top">
        <a href="#/" aria-label="여행 목록">←</a>
        <h1>{trip.name}</h1>
        <a href={`#/trip/${trip.id}/settings`} aria-label="여행 설정">⚙️</a>
      </header>
      <ShareBar trip={trip} onChange={reload} />
      <nav class="tabs">{tabLink('entries', '지출')}{tabLink('settle', '정산')}{tabLink('map', '지도')}</nav>
      {body}
    </main>
  )
}
