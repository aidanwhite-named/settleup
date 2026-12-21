import { openDB, type IDBPDatabase } from 'idb'
import type { Entry, Trip } from '../model/types'

export interface PhotoRecord { id: string; type: string; buf: ArrayBuffer }

/** 깃허브와 지난번에 맞춘 내용. 기록과 같은 곳에 두어, 기록이 통째로 사라지면 함께 사라지게 한다(지운 것으로 오해하지 않게). */
export interface SyncState { id: 'sync'; repo: string; base: Record<string, { sha: string; value: unknown }>; at?: string }

/** 기록을 두는 곳. 이 PC에서 실행하면 프로젝트의 data 폴더, 배포한 앱에서는 브라우저. */
export interface Backend {
  trips(): Promise<Trip[]>
  entries(tripId: string): Promise<Entry[]>
  get<T>(store: 'trips' | 'entries', id: string): Promise<T | undefined>
  put(store: 'trips' | 'entries', value: Trip | Entry): Promise<void>
  getPhoto(id: string): Promise<PhotoRecord | undefined>
  putPhoto(p: PhotoRecord): Promise<void>
  remove(store: 'trips' | 'entries' | 'photos', id: string): Promise<void>
  all(): Promise<{ trips: Trip[]; entries: Entry[]; photos: string[] }>
  getState(): Promise<SyncState | undefined>
  putState(s: SyncState): Promise<void>
}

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

let statep: Promise<IDBPDatabase> | null = null
const stateDb = () => (statep ??= openDB('settleup-sync', 1, { upgrade: d => { d.createObjectStore('state', { keyPath: 'id' }) } }))

export const browserBackend: Backend = {
  trips: async () => (await db()).getAll('trips'),
  entries: async tripId => (await db()).getAllFromIndex('entries', 'byTrip', tripId),
  get: async (store, id) => (await db()).get(store, id),
  put: async (store, value) => { await (await db()).put(store, value) },
  getPhoto: async id => (await db()).get('photos', id),
  putPhoto: async p => { await (await db()).put('photos', p) },
  remove: async (store, id) => { await (await db()).delete(store, id) },
  all: async () => {
    const d = await db()
    const [trips, entries, photos] = await Promise.all([d.getAll('trips'), d.getAll('entries'), d.getAllKeys('photos')])
    return { trips, entries, photos: photos as string[] }
  },
  getState: async () => (await stateDb()).get('state', 'sync'),
  putState: async s => { await (await stateDb()).put('state', s) },
}

export const STORAGE_ERROR = 'settleup:storage-error'

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  let status = 0
  try {
    const res = await fetch(`/local/${path}`, { ...init, headers: { 'x-settleup': '1', ...init.headers } })
    if (res.ok || res.status === 404) return res
    status = res.status
  } catch { /* 서버가 꺼짐 */ }
  dispatchEvent(new Event(STORAGE_ERROR))
  throw new Error(`폴더에 저장하거나 읽지 못했습니다 (${status})`)
}
const json = async <T,>(res: Response): Promise<T | undefined> => (res.status === 404 ? undefined : res.json())

export const folderBackend: Backend = {
  trips: async () => (await json<Trip[]>(await call('trips'))) ?? [],
  entries: async tripId => (await json<Entry[]>(await call(`entries?trip=${encodeURIComponent(tripId)}`))) ?? [],
  get: async (store, id) => json(await call(`${store}/${encodeURIComponent(id)}`)),
  put: async (store, value) => { await call(`${store}/${encodeURIComponent(value.id)}`, { method: 'PUT', body: JSON.stringify(value) }) },
  getPhoto: async id => {
    const res = await call(`photos/${encodeURIComponent(id)}`)
    return res.status === 404 ? undefined : { id, type: res.headers.get('content-type') ?? 'image/jpeg', buf: await res.arrayBuffer() }
  },
  putPhoto: async p => { await call(`photos/${encodeURIComponent(p.id)}`, { method: 'PUT', body: p.buf, headers: { 'content-type': p.type } }) },
  remove: async (store, id) => { await call(`${store}/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
  all: async () => {
    const res = await call('all')
    if (!res.ok) throw new Error('폴더의 기록을 읽지 못했어요')
    return res.json()
  },
  getState: async () => json(await call('state/sync')),
  putState: async s => { await call('state/sync', { method: 'PUT', body: JSON.stringify(s) }) },
}

/** 브라우저에 있던 여행을 폴더로 복사한다. 폴더에 이미 있는 여행은 건드리지 않고, 브라우저의 원본도 지우지 않는다. */
export async function copyTrips(from: Backend, to: Backend): Promise<number> {
  const have = new Set((await to.trips()).map(t => t.id))
  let copied = 0
  for (const t of await from.trips()) {
    if (have.has(t.id)) continue
    const copyPhoto = async (pid: string) => {
      const p = await from.getPhoto(pid)
      if (p) await to.putPhoto(p)
    }
    for (const p of t.photos ?? []) await copyPhoto(p.id)
    for (const e of await from.entries(t.id)) {
      for (const pid of e.photoIds) await copyPhoto(pid)
      await to.put('entries', e)
    }
    await to.put('trips', t) // 중간에 끊기면 다음에 다시 복사하도록 여행을 맨 나중에 쓴다
    copied++
  }
  return copied
}

export const usesFolder = () => (globalThis as { __SETTLEUP_FOLDER__?: boolean }).__SETTLEUP_FOLDER__ === true

const MOVED = 'settleup:movedToFolder'
let ready: Promise<Backend> | null = null
/** 이 브라우저에서 폴더 저장을 처음 쓸 때 한 번만 옛 기록을 옮긴다. */
export function backend(): Promise<Backend> {
  if (!usesFolder()) return Promise.resolve(browserBackend)
  ready ??= (async () => {
    if (!localStorage.getItem(MOVED)) {
      await copyTrips(browserBackend, folderBackend)
      localStorage.setItem(MOVED, new Date().toISOString())
    }
    return folderBackend
  })()
  ready.catch(() => { ready = null }) // 실패하면 다음 요청에서 다시 시도한다
  return ready
}
