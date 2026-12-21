import { useEffect, useState } from 'preact/hooks'
import type { Trip } from '../model/types'
import { hasMapData } from '../map/layout'
import { loadShared } from '../share/client'
import type { Snapshot } from '../share/snapshot'
import { MapView } from './MapView'
import { PhotoAlbum } from './PhotoAlbum'
import { Emblem } from './people'
import { SheetView } from './SheetView'

export function SharePage(props: { id: string }) {
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined)
  const [err, setErr] = useState('')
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
      <header class="top"><Emblem /><div class="title"><h1>{trip.name} 정산</h1><small>{period} · {snap.publishedAt.slice(0, 10)} 기준</small></div></header>
      <div class={hasMapData(snap.entries) ? 'desk with-map' : 'desk'}>
        <div class="desk-main">
          <SheetView trip={trip} entries={snap.entries} readOnly />
          <PhotoAlbum entries={snap.entries} photos={trip.photos} photoUrl={photoUrl} />
        </div>
        <MapView trip={trip} entries={snap.entries} photoUrl={photoUrl} />
      </div>
    </main>
  )
}
