import type { Entry, Trip } from '../model/types'
import { getPhoto, getTrip, listEntries } from '../store/db'
import { blobToDataUrl } from '../store/backup'
import { resizeImage } from '../photo/resize'
import { isGuestPhoto } from './guest'

export interface Snapshot {
  version: 1
  trip: Omit<Trip, 'share' | 'lastBackupAt' | 'removedGuests'>
  entries: Entry[]
  photos: Record<string, string>
  publishedAt: string
}

export async function buildSnapshot(
  tripId: string,
  shrink: (b: Blob) => Promise<Blob> = b => resizeImage(b, 800),
): Promise<Snapshot> {
  const trip = await getTrip(tripId)
  if (!trip) throw new Error('여행을 찾을 수 없습니다')
  const { share: _s, lastBackupAt: _l, removedGuests: _r, ...publicTrip } = trip
  if (publicTrip.photos) publicTrip.photos = publicTrip.photos.filter(p => !isGuestPhoto(p, trip))
  const entries = await listEntries(tripId)
  const photos: Record<string, string> = {}
  for (const id of [...entries.flatMap(e => e.photoIds), ...(publicTrip.photos ?? []).map(p => p.id)]) {
    const b = await getPhoto(id)
    if (b) photos[id] = await blobToDataUrl(await shrink(b))
  }
  return { version: 1, trip: publicTrip, entries, photos, publishedAt: new Date().toISOString() }
}
