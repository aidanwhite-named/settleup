import { newId, type PhotoKind, type Trip, type TripPhoto } from '../model/types'
import { PhotoError } from '../photo/add'
import { resizeImage } from '../photo/resize'
import { getTrip, savePhoto, saveTrip } from '../store/db'

export interface GuestPhoto { id: string; kind: PhotoKind; mine: boolean }

const TOKEN = 'settleup:guest'
let memory = ''
/** 이 기기에서 올린 사진을 나중에 지울 수 있게 하는 표. 브라우저에 못 적으면 화면을 닫을 때까지만 쓴다. */
function guestToken(): string {
  try {
    const old = localStorage.getItem(TOKEN)
    if (old) return old
    const made = newId()
    localStorage.setItem(TOKEN, made)
    return made
  } catch { return (memory ||= newId()) }
}

const url = (shareId: string, photoId = '') => `/api/share-photos/${encodeURIComponent(shareId)}${photoId && `/${encodeURIComponent(photoId)}`}`
const isJson = (res: Response) => !!res.headers.get('content-type')?.includes('application/json')

export async function listGuestPhotos(shareId: string): Promise<GuestPhoto[]> {
  const res = await fetch(url(shareId), { headers: { 'x-guest-token': guestToken() } })
  if (!res.ok || !isJson(res)) throw new Error('받은 사진을 불러오지 못했어요')
  return res.json()
}

/** 사진 하나. 그사이 지워졌으면 null */
export async function loadGuestPhoto(shareId: string, id: string): Promise<Blob | null> {
  const res = await fetch(url(shareId, id))
  if (res.status === 404) return null
  if (!res.ok) throw new Error('받은 사진을 불러오지 못했어요')
  return res.blob()
}

/** 고른 사진을 줄여 한 장씩 올린다. 읽지 못한 사진은 건너뛰고 그 수를 돌려준다. */
export async function uploadGuestPhotos(shareId: string, kind: PhotoKind, files: FileList | File[], done: (p: GuestPhoto, blob: Blob) => void): Promise<number> {
  let failed = 0
  for (const f of Array.from(files)) {
    let blob: Blob
    try { blob = await resizeImage(f, 1600) } catch { failed++; continue }
    let res: Response
    try {
      res = await fetch(`${url(shareId)}?kind=${kind}`, { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-guest-token': guestToken() }, body: blob })
    } catch { throw new PhotoError('인터넷에 연결된 뒤 다시 올려 주세요') }
    if (res.status === 409) throw new PhotoError('이 링크에는 사진을 더 올릴 수 없어요(100장까지)')
    if (res.status === 404) throw new PhotoError('공유가 중지되어 올릴 수 없어요')
    if (!res.ok) throw new PhotoError(`사진을 올리지 못했어요 (${res.status})`)
    done({ id: (await res.json() as { id: string }).id, kind, mine: true }, blob)
  }
  return failed
}

/** 공유 화면의 사진을 지운다. editToken이 있으면 공유를 만든 사람으로서 지운다. */
export async function deleteGuestPhoto(shareId: string, id: string, editToken?: string): Promise<void> {
  const res = await fetch(url(shareId, id), { method: 'DELETE', headers: editToken ? { 'x-edit-token': editToken } : { 'x-guest-token': guestToken() } }).catch(() => null)
  if (res?.status === 204 || (res?.status === 404 && isJson(res))) return
  throw new PhotoError('공유 화면의 사진을 지우지 못했어요. 인터넷에 연결하고, 공유 링크를 만든 주소에서 다시 지워 주세요')
}

/** 지금 공유 링크로 받은 사진인지. 공유 화면이 직접 불러오므로 공유 내용에는 다시 넣지 않는다. */
export const isGuestPhoto = (p: TripPhoto, trip: Pick<Trip, 'share'>) => !!p.guest && p.guest === trip.share?.id

/** 공유 링크로 받은 새 사진을 여행에 넣는다. 넣은 것이 있으면 true */
export async function pullGuestPhotos(tripId: string): Promise<boolean> {
  const share = (await getTrip(tripId))?.share
  if (!share) return false
  const isNew = (trip: Trip, id: string) => !trip.photos?.some(p => p.id === id) && !trip.removedGuests?.includes(id)
  const got: TripPhoto[] = []
  for (const g of await listGuestPhotos(share.id)) {
    const trip = await getTrip(tripId)
    if (!trip || !isNew(trip, g.id)) continue
    const blob = await loadGuestPhoto(share.id, g.id)
    if (!blob) continue
    await savePhoto(blob, g.id)
    got.push({ id: g.id, kind: g.kind, guest: share.id })
  }
  // 받는 동안 고친 내용을 되돌리지 않게 다시 읽어서 더한다
  const now = await getTrip(tripId)
  const add = now ? got.filter(p => isNew(now, p.id)) : []
  if (!now || add.length === 0) return false
  await saveTrip({ ...now, photos: [...(now.photos ?? []), ...add] })
  return true
}
