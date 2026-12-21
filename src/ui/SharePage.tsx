import { useEffect, useState } from 'preact/hooks'
import type { Entry, Trip } from '../model/types'
import { hasMapData } from '../map/layout'
import { loadShared } from '../share/client'
import type { Snapshot } from '../share/snapshot'
import { EntryCard, MapView } from './MapView'
import { SheetView } from './SheetView'

export function SharePage(props: { id: string }) {
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Entry | null>(null)
  useEffect(() => {
    loadShared(props.id).then(setSnap).catch(e => setErr((e as Error).message))
  }, [props.id])

  if (err) return <main class="page"><p class="warn">{err}</p></main>
  if (snap === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (snap === null) return <main class="page"><p>공유가 중지되었거나 없는 링크입니다</p></main>

  const trip = snap.trip as Trip
  const photoUrl = (id: string) => Promise.resolve(snap.photos[id] ?? '')
  const period = trip.startDate === trip.endDate ? trip.startDate : `${trip.startDate} ~ ${trip.endDate}`

  return (
    <main class="page full">
      <header class="top"><h1>{trip.name} 정산</h1></header>
      <p class="muted">{period} · {snap.publishedAt.slice(0, 10)} 기준</p>
      <div class={hasMapData(snap.entries) ? 'desk with-map' : 'desk'}>
        <SheetView trip={trip} entries={snap.entries} readOnly onDetail={e => setOpen(e)} />
        <MapView trip={trip} entries={snap.entries} photoUrl={photoUrl} />
      </div>
      {open && (
        <div class="drawer-backdrop" onClick={ev => { if (ev.target === ev.currentTarget) setOpen(null) }}>
          <div class="drawer" role="dialog" aria-label="지출 사진">
            <div class="row end"><button type="button" onClick={() => setOpen(null)}>닫기</button></div>
            <div class="card"><EntryCard trip={trip} entry={open} photoUrl={photoUrl} /></div>
          </div>
        </div>
      )}
    </main>
  )
}
