import { newId, type Trip } from '../model/types'
import { saveTrip } from '../store/db'
import { buildSnapshot, type Snapshot } from './snapshot'

export const shareUrl = (id: string) => `${location.origin}/s/${id}`

export async function publishShare(trip: Trip): Promise<Trip> {
  const share = trip.share ?? { id: newId(), token: newId() }
  const withShare = { ...trip, share }
  const snap = await buildSnapshot(trip.id)
  let res: Response
  try {
    res = await fetch(`/api/share/${share.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-edit-token': share.token },
      body: JSON.stringify(snap),
    })
  } catch {
    throw new Error('인터넷에 연결된 뒤 다시 시도하세요')
  }
  if (res.status === 413) throw new Error('사진이 너무 많아 공유할 수 없어요. 사진 일부를 빼고 다시 시도하세요')
  if (!res.ok) throw new Error('공유하지 못했어요 (' + res.status + ')')
  // 업로드가 성공한 뒤에만 공유 상태를 저장한다(실패하면 없는 링크를 보여 주게 됨)
  await saveTrip(withShare)
  return withShare
}

export async function unpublishShare(trip: Trip): Promise<Trip> {
  if (!trip.share) return trip
  let res: Response
  try {
    res = await fetch(`/api/share/${trip.share.id}`, { method: 'DELETE', headers: { 'x-edit-token': trip.share.token } })
  } catch {
    throw new Error('인터넷에 연결된 뒤 다시 시도하세요')
  }
  if (!res.ok && res.status !== 404) throw new Error('공유를 중지하지 못했어요 (' + res.status + ')')
  const { share: _s, ...rest } = trip
  await saveTrip(rest)
  return rest
}

export async function loadShared(id: string): Promise<Snapshot | null> {
  const res = await fetch(`/api/share-data/${encodeURIComponent(id)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error('공유 데이터를 불러오지 못했어요')
  return res.json()
}
