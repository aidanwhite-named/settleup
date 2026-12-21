import type { Entry, Trip } from '../model/types'
import type { Backend, PhotoRecord, SyncState } from '../store/backend'
import { canonical, mergeRecord, sameValue } from './merge'
import type { Remote } from './github'

type Row = Trip | Entry
type Store = 'trips' | 'entries'
const PATH = /^(trips|entries)\/([A-Za-z0-9_-]{1,80})\.json$/
const PHOTO = /^photos\/([A-Za-z0-9_-]{1,80})\.(jpg|png|webp)$/
const EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' }
const TYPE: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

const photoIds = (rows: Iterable<Row>) => {
  const ids = new Set<string>()
  for (const r of rows) for (const p of 'photoIds' in r ? r.photoIds : (r.photos ?? []).map(x => x.id)) ids.add(p)
  return ids
}

/** 앱을 열면 저절로 생기는, 아무것도 적지 않은 여행은 올리지 않는다 */
const untouched = (t: Trip, entries: Entry[]) =>
  t.members.every(m => !m.name.trim()) && !(t.photos?.length) && !entries.some(e => e.tripId === t.id)

async function each<T>(list: Iterable<T>, job: (x: T) => Promise<void>, at = 4) {
  const rest = [...list]
  await Promise.all(Array.from({ length: at }, async () => { for (let x = rest.shift(); x !== undefined; x = rest.shift()) await job(x) }))
}

async function readLocal(local: Backend) {
  const all = await local.all()
  const rows = new Map<string, Row>()
  for (const t of all.trips) rows.set(`trips/${t.id}.json`, t)
  for (const e of all.entries) rows.set(`entries/${e.id}.json`, e)
  return { ...all, rows }
}

/**
 * 이 기기와 저장소를 양쪽으로 맞춘다. 지난번에 맞춘 내용(base)과 견주어 어느 쪽이 바뀌었는지 안다.
 * - 한쪽만 바뀌었으면 그쪽을 따르고, 둘 다 바뀌었으면 칸별로 합친다.
 * - 한쪽에서 지우고 다른 쪽에서 고쳤으면 고친 것을 남긴다.
 * 저장소에 먼저 올린 뒤 이 기기에 쓰므로, 중간에 끊겨도 다음에 이어서 맞추면 된다.
 */
export async function syncOnce(local: Backend, remote: Remote, state: SyncState): Promise<{ state: SyncState; pulled: boolean; pushed: boolean }> {
  for (let round = 0; round < 5; round++) {
    const head = await remote.head()
    const mine = await readLocal(local)
    const base = state.base
    const theirs = new Map<string, Row>()
    await each([...head.files].filter(([p]) => PATH.test(p)), async ([path, sha]) => {
      if (base[path]?.sha === sha) return void theirs.set(path, base[path].value as Row)
      let row: Row | null = null
      try { row = JSON.parse(new TextDecoder().decode(await remote.read(sha))) } catch (e) { if (!(e instanceof SyntaxError)) throw e }
      // 알아볼 수 없는 파일은 지워진 것으로 오해하지 않게 여기서 멈춘다
      if (row?.id !== PATH.exec(path)![2]) throw new Error(`저장소의 ${path} 파일을 읽지 못했어요`)
      theirs.set(path, row)
    })

    const final = new Map<string, Row>()
    for (const path of new Set([...mine.rows.keys(), ...theirs.keys()])) {
      const m = mine.rows.get(path), t = theirs.get(path), b = base[path]?.value as Row | undefined
      if (m && t) final.set(path, sameValue(m, t) ? t : mergeRecord<Row>(b, m, t))
      else if (m) { if (!(b && sameValue(m, b)) && !(!b && path.startsWith('trips/') && untouched(m as Trip, mine.entries))) final.set(path, m) }
      else if (t && !(b && sameValue(t, b))) final.set(path, t)
    }
    // 여행이 지워졌으면 다른 기기에서 고쳐 되살아난 지출도 갈 곳이 없으므로 함께 지운다
    for (const [path, row] of final) {
      if (!('tripId' in row)) continue
      const home = `trips/${row.tripId}.json`
      if (!final.has(home) && (theirs.has(path) || base[path] || base[home])) final.delete(path)
    }

    // 사진은 한 번 올리면 내용이 바뀌지 않으므로 있고 없고만 견준다
    const wanted = photoIds(final.values())
    const onRemote = new Map<string, { path: string; sha: string; ext: string }>()
    for (const [path, sha] of head.files) { const p = PHOTO.exec(path); if (p) onRemote.set(p[1], { path, sha, ext: p[2] }) }
    const have = new Set(mine.photos)

    const changes = new Map<string, string | null>()
    const shas = new Map<string, string>()
    await each(final, async ([path, row]) => {
      const t = theirs.get(path)
      if (t && sameValue(t, row)) return void shas.set(path, head.files.get(path)!)
      const sha = await remote.write(new TextEncoder().encode(canonical(row) + '\n'))
      shas.set(path, sha)
      changes.set(path, sha)
    })
    for (const path of theirs.keys()) if (!final.has(path)) changes.set(path, null)
    await each(wanted, async id => {
      if (onRemote.has(id) || !have.has(id)) return
      const p = await local.getPhoto(id)
      if (p) changes.set(`photos/${id}.${EXT[p.type] ?? 'jpg'}`, await remote.write(new Uint8Array(p.buf)))
    }, 2)
    for (const [id, p] of onRemote) if (!wanted.has(id)) changes.set(p.path, null)
    const incoming: PhotoRecord[] = []
    await each(wanted, async id => {
      const p = onRemote.get(id)
      if (p && !have.has(id)) incoming.push({ id, type: TYPE[p.ext], buf: new Uint8Array(await remote.read(p.sha)).buffer })
    })

    if (changes.size > 0 && !(await remote.commit(head, changes, '여행 기록 맞추기'))) continue // 그 사이 다른 기기가 올렸으면 처음부터 다시

    // 여기부터 이 기기에 쓴다. 맞추는 동안 고친 기록은 건드리지 않고 다음번에 맞춘다
    const now = await readLocal(local)
    const next: SyncState['base'] = {}
    let pulled = false
    for (const p of incoming) { await local.putPhoto(p); pulled = true }
    for (const path of new Set([...final.keys(), ...mine.rows.keys(), ...now.rows.keys(), ...Object.keys(base)])) {
      const row = final.get(path), before = mine.rows.get(path), current = now.rows.get(path)
      const [, store, id] = PATH.exec(path)! as unknown as [string, Store, string]
      if (!sameValue(before, current)) {
        // 이 기기의 새 값과 다음에 견줄 기준: 올린 내용에 이미 들어간, 맞추기 전의 이 기기 값
        if (row && before && sameValue(row, before)) next[path] = { sha: shas.get(path)!, value: row }
        else if (base[path]) next[path] = base[path]
        continue
      }
      if (row) {
        if (!sameValue(row, current)) { await local.put(store, row); pulled = true }
        next[path] = { sha: shas.get(path)!, value: row }
      } else if (current && !(store === 'trips' && !base[path] && !theirs.has(path))) {
        await local.remove(store, id)
        pulled = true
      }
    }
    // 저쪽에서 지운 기록에 붙어 있던 사진. 쓰는 중인 글에 붙은 사진은 여기에 들지 않는다
    const used = photoIds([...final.values(), ...now.rows.values()].filter(r => final.has(`${'tripId' in r ? 'entries' : 'trips'}/${r.id}.json`)))
    for (const id of photoIds(mine.rows.values())) if (!used.has(id) && have.has(id)) await local.remove('photos', id)
    return { state: { ...state, base: next, at: new Date().toISOString() }, pulled, pushed: changes.size > 0 }
  }
  throw new Error('다른 기기가 계속 올리는 중이에요. 잠시 뒤 다시 하세요')
}
