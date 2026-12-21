import { useEffect, useRef, useState } from 'preact/hooks'
import type { PhotoKind, Trip } from '../model/types'
import { hasMapData } from '../map/layout'
import { loadShared } from '../share/client'
import { deleteGuestPhoto, listGuestPhotos, loadGuestPhoto, uploadGuestPhotos, type GuestPhoto } from '../share/guest'
import type { Snapshot } from '../share/snapshot'
import { MapView } from './MapView'
import { PhotoAlbum } from './PhotoAlbum'
import { Emblem } from './people'
import { SheetView } from './SheetView'

export function SharePage(props: { id: string }) {
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [guests, setGuests] = useState<GuestPhoto[]>([])
  const blobs = useRef(new Map<string, Blob>()) // 방금 올린 사진은 다시 내려받지 않는다
  useEffect(() => {
    loadShared(props.id).then(setSnap).catch(e => setErr((e as Error).message))
    // 받은 사진을 못 불러와도 정산은 볼 수 있어야 한다. 그사이 올린 사진은 남긴다
    listGuestPhotos(props.id).then(list => setGuests(now => [...list, ...now.filter(g => !list.some(x => x.id === g.id))])).catch(() => {})
  }, [props.id])

  if (err) return <main class="page"><p class="warn">{err}</p></main>
  if (snap === undefined) return <main class="page"><p class="muted">불러오는 중…</p></main>
  if (snap === null) return <main class="page"><p>공유가 중지되었거나 없는 링크입니다</p></main>

  const trip = snap.trip as Trip
  const photoUrl = async (id: string) => {
    if (snap.photos[id]) return snap.photos[id]
    const blob = blobs.current.get(id) ?? await loadGuestPhoto(props.id, id)
    if (!blob) return ''
    blobs.current.set(id, blob)
    return URL.createObjectURL(blob)
  }
  const photos = [...(trip.photos ?? []), ...guests.filter(g => !trip.photos?.some(p => p.id === g.id))]
  const upload = (kind: PhotoKind, files: FileList) => uploadGuestPhotos(props.id, kind, files, (g, blob) => {
    blobs.current.set(g.id, blob)
    setGuests(now => [...now, g])
  })
  const remove = async (id: string) => {
    await deleteGuestPhoto(props.id, id)
    setGuests(now => now.filter(g => g.id !== id))
  }
  const period = trip.startDate === trip.endDate ? trip.startDate : `${trip.startDate} ~ ${trip.endDate}`

  return (
    <main class="page full">
      <header class="top"><Emblem /><div class="title"><h1>{trip.name}</h1><small>{period}</small></div></header>
      <div class={hasMapData(snap.entries) ? 'desk with-map' : 'desk'}>
        <div class="desk-main">
          <SheetView trip={trip} entries={snap.entries} readOnly />
        </div>
        <MapView trip={trip} entries={snap.entries} photoUrl={photoUrl} />
        <div class="desk-photos">
          <PhotoAlbum entries={snap.entries} photos={photos} photoUrl={photoUrl} onAdd={upload} onRemove={remove} canRemove={id => guests.some(g => g.id === id && g.mine)} />
        </div>
      </div>
    </main>
  )
}
