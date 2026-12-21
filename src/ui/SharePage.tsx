import { useEffect, useState } from 'preact/hooks'
import type { Trip } from '../model/types'
import { loadShared } from '../share/client'
import type { Snapshot } from '../share/snapshot'
import { SettlementView } from './SettlementView'
import { MapView } from './MapView'

export function SharePage(props: { id: string }) {
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<'settle' | 'map'>('settle')
  useEffect(() => {
    loadShared(props.id).then(setSnap).catch(e => setErr((e as Error).message))
  }, [props.id])

  if (err) return <main class="page"><p class="warn">{err}</p></main>
  if (snap === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (snap === null) return <main class="page"><p>공유가 중지되었거나 없는 링크입니다</p></main>

  const trip = snap.trip as Trip
  return (
    <main class={tab === 'map' ? 'page wide' : 'page'}>
      <header class="top">
        <h1>{trip.name} 정산</h1>
      </header>
      <p class="muted">{trip.startDate} ~ {trip.endDate} · {trip.members.map(m => m.name).join(', ')} · {snap.publishedAt.slice(0, 10)} 기준</p>
      <nav class="tabs">
        <button type="button" class={tab === 'settle' ? 'tab active' : 'tab'} onClick={() => setTab('settle')}>정산</button>
        <button type="button" class={tab === 'map' ? 'tab active' : 'tab'} onClick={() => setTab('map')}>동선 지도</button>
      </nav>
      {tab === 'settle'
        ? <SettlementView trip={trip} entries={snap.entries} readOnly />
        : <MapView trip={trip} entries={snap.entries} photoUrl={id => Promise.resolve(snap.photos[id] ?? '')} />}
    </main>
  )
}
