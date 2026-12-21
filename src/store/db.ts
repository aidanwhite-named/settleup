import { compareEntries, newId, type Entry, type Trip } from '../model/types'
import { backend } from './backend'

/** 이 기기에서 기록을 고쳤다는 알림 */
export const CHANGED = 'settleup:changed'
const changed = () => { dispatchEvent(new Event(CHANGED)) }

export function blobToArrayBuffer(b: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer)
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(b)
  })
}

export async function listTrips(): Promise<Trip[]> {
  const all = await (await backend()).trips()
  return all.sort((a, b) => b.startDate.localeCompare(a.startDate))
}
export async function getTrip(id: string): Promise<Trip | undefined> {
  return (await backend()).get<Trip>('trips', id)
}
export async function saveTrip(t: Trip): Promise<void> {
  await (await backend()).put('trips', t)
  changed()
}
export async function deleteTrip(id: string): Promise<void> {
  const entries = await listEntries(id)
  for (const e of entries) await deleteEntry(e.id)
  for (const p of (await getTrip(id))?.photos ?? []) await deletePhoto(p.id)
  await (await backend()).remove('trips', id)
  changed()
}

export async function listEntries(tripId: string): Promise<Entry[]> {
  const all = await (await backend()).entries(tripId)
  return all.sort(compareEntries)
}
export async function getEntry(id: string): Promise<Entry | undefined> {
  return (await backend()).get<Entry>('entries', id)
}
export async function saveEntry(e: Entry): Promise<void> {
  await (await backend()).put('entries', e)
  changed()
}
export async function deleteEntry(id: string): Promise<void> {
  const d = await backend()
  const e = await d.get<Entry>('entries', id)
  if (!e) return
  for (const pid of e.photoIds) await d.remove('photos', pid)
  await d.remove('entries', id)
  changed()
}

export async function savePhoto(blob: Blob): Promise<string> {
  const id = newId()
  await (await backend()).putPhoto({ id, type: blob.type || 'image/jpeg', buf: await blobToArrayBuffer(blob) })
  return id
}
export async function getPhoto(id: string): Promise<Blob | undefined> {
  const rec = await (await backend()).getPhoto(id)
  return rec ? new Blob([rec.buf], { type: rec.type }) : undefined
}
export async function deletePhoto(id: string): Promise<void> {
  await (await backend()).remove('photos', id)
}

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
