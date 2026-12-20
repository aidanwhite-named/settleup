import { openDB, type IDBPDatabase } from 'idb'
import { newId, type Entry, type Trip } from '../model/types'

interface PhotoRecord { id: string; type: string; buf: ArrayBuffer }

let dbp: Promise<IDBPDatabase> | null = null
function db() {
  dbp ??= openDB('settleup', 1, {
    upgrade(d) {
      d.createObjectStore('trips', { keyPath: 'id' })
      const entries = d.createObjectStore('entries', { keyPath: 'id' })
      entries.createIndex('byTrip', 'tripId')
      d.createObjectStore('photos', { keyPath: 'id' })
    },
  })
  return dbp
}

export function blobToArrayBuffer(b: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer)
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(b)
  })
}

export async function listTrips(): Promise<Trip[]> {
  const all = (await (await db()).getAll('trips')) as Trip[]
  return all.sort((a, b) => b.startDate.localeCompare(a.startDate))
}
export async function getTrip(id: string): Promise<Trip | undefined> {
  return (await db()).get('trips', id)
}
export async function saveTrip(t: Trip): Promise<void> {
  await (await db()).put('trips', t)
}
export async function deleteTrip(id: string): Promise<void> {
  const entries = await listEntries(id)
  for (const e of entries) await deleteEntry(e.id)
  await (await db()).delete('trips', id)
}

export async function listEntries(tripId: string): Promise<Entry[]> {
  const all = (await (await db()).getAllFromIndex('entries', 'byTrip', tripId)) as Entry[]
  return all.sort((a, b) => a.at.localeCompare(b.at))
}
export async function getEntry(id: string): Promise<Entry | undefined> {
  return (await db()).get('entries', id)
}
export async function saveEntry(e: Entry): Promise<void> {
  await (await db()).put('entries', e)
}
export async function deleteEntry(id: string): Promise<void> {
  const d = await db()
  const e = (await d.get('entries', id)) as Entry | undefined
  if (!e) return
  for (const pid of e.photoIds) await d.delete('photos', pid)
  await d.delete('entries', id)
}

export async function savePhoto(blob: Blob): Promise<string> {
  const id = newId()
  const rec: PhotoRecord = { id, type: blob.type || 'image/jpeg', buf: await blobToArrayBuffer(blob) }
  await (await db()).put('photos', rec)
  return id
}
export async function getPhoto(id: string): Promise<Blob | undefined> {
  const rec = (await (await db()).get('photos', id)) as PhotoRecord | undefined
  return rec ? new Blob([rec.buf], { type: rec.type }) : undefined
}
export async function deletePhoto(id: string): Promise<void> {
  await (await db()).delete('photos', id)
}

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
