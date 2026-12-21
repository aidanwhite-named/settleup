import { newId, type Entry, type Trip } from '../model/types'
import { getPhoto, getTrip, listEntries, saveEntry, savePhoto, saveTrip } from './db'

export interface BackupFile {
  version: 1
  trip: Trip
  entries: Entry[]
  photos: Record<string, string> // dataURL
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

export function dataUrlToBlob(url: string): Blob {
  const [head, data] = url.split(',')
  const type = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream'
  const bin = atob(data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export async function exportTrip(tripId: string): Promise<BackupFile> {
  const trip = await getTrip(tripId)
  if (!trip) throw new Error('여행을 찾을 수 없습니다')
  const entries = await listEntries(tripId)
  const photos: Record<string, string> = {}
  for (const pid of [...entries.flatMap(e => e.photoIds), ...(trip.photos ?? []).map(p => p.id)]) {
    const b = await getPhoto(pid)
    if (b) photos[pid] = await blobToDataUrl(b)
  }
  const stamped = { ...trip, lastBackupAt: new Date().toISOString() }
  await saveTrip(stamped)
  return { version: 1, trip: stamped, entries, photos }
}

export async function importTrip(file: BackupFile): Promise<string> {
  if (file?.version !== 1 || !file.trip || !Array.isArray(file.entries)) throw new Error('백업 파일 형식이 올바르지 않습니다')
  const tripId = newId()
  const { share: _share, ...rest } = file.trip
  const photoMap = new Map<string, string>()
  for (const [oldId, url] of Object.entries(file.photos ?? {})) photoMap.set(oldId, await savePhoto(dataUrlToBlob(url)))
  const own = (rest.photos ?? []).flatMap(p => { const id = photoMap.get(p.id); return id ? [{ ...p, id }] : [] })
  await saveTrip({ ...rest, id: tripId, name: file.trip.name, lastBackupAt: new Date().toISOString(), ...(rest.photos ? { photos: own } : {}) })
  for (const e of file.entries) {
    await saveEntry({
      ...e,
      id: newId(),
      tripId,
      photoIds: e.photoIds.map(p => photoMap.get(p)).filter((p): p is string => !!p),
    })
  }
  return tripId
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
export function backupReminderDue(trip: Trip, now: Date): boolean {
  if (!trip.lastBackupAt) return true
  return now.getTime() - new Date(trip.lastBackupAt).getTime() > WEEK_MS
}
