import type { Entry, Trip } from '../../src/model/types'
import type { Backend, PhotoRecord, SyncState } from '../../src/store/backend'
import type { Remote } from '../../src/sync/github'

export function device() {
  const trips = new Map<string, Trip>(), entries = new Map<string, Entry>(), photos = new Map<string, PhotoRecord>()
  const stores: Record<string, Map<string, unknown>> = { trips, entries, photos }
  const copy = <T,>(v: T): T => structuredClone(v)
  let state: SyncState = { id: 'sync', repo: 'a/b', base: {} }
  const backend = {
    all: async () => ({ trips: copy([...trips.values()]), entries: copy([...entries.values()]), photos: [...photos.keys()] }),
    put: async (s: string, v: { id: string }) => { stores[s].set(v.id, copy(v)) },
    remove: async (s: string, id: string) => { stores[s].delete(id) },
    getPhoto: async (id: string) => photos.get(id),
    putPhoto: async (p: PhotoRecord) => { photos.set(p.id, p) },
  } as unknown as Backend
  return { trips, entries, photos, backend, get state() { return state }, set state(s) { state = s } }
}

export function hub() {
  const blobs = new Map<string, Uint8Array>()
  let files = new Map<string, string>()
  let commit = 0
  const remote: Remote & { beforeCommit?(): Promise<void> } = {
    head: async () => ({ commit: String(commit), tree: '', files: new Map(files) }),
    read: async sha => blobs.get(sha)!,
    write: async data => { const sha = `s${blobs.size}`; blobs.set(sha, data); return sha },
    commit: async (from, changes) => {
      const hook = remote.beforeCommit
      remote.beforeCommit = undefined
      await hook?.()
      if (from.commit !== String(commit)) return false
      files = new Map(files)
      for (const [p, sha] of changes) sha === null ? files.delete(p) : files.set(p, sha)
      commit++
      return true
    },
  }
  return { remote, paths: () => [...files.keys()].sort(), put: (p: string, text: string) => { const sha = `x${blobs.size}`; blobs.set(sha, new TextEncoder().encode(text)); files.set(p, sha); commit++ }, commits: () => commit }
}
