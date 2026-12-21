import type { Trip } from '../model/types'
import { unpublishShare } from '../share/client'
import { deleteTrip } from './db'
import { clearTripDrafts } from '../ui/draft'

/** 여행 삭제: 공유 중이면 먼저 공유 링크를 지운다. 실패(오프라인 등)하면 여행도 지우지 않고 오류를 그대로 던진다. */
export async function removeTrip(trip: Trip, unpublish: (t: Trip) => Promise<Trip> = unpublishShare): Promise<void> {
  if (trip.share) await unpublish(trip)
  await deleteTrip(trip.id)
  clearTripDrafts(trip.id)
}
