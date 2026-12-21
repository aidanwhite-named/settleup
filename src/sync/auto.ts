import { backend, usesFolder, type SyncState } from '../store/backend'
import { CHANGED } from '../store/db'
import { directApi, github, localApi, REPO, SyncError, type Api } from './github'
import { syncOnce } from './engine'

export const SYNCED = 'settleup:synced'
const TOKEN = 'settleup.github.key'
const EMPTY: SyncState = { id: 'sync', repo: '', base: {} }

export interface SyncStatus {
  /** off: 연결 안 함, idle: 연결됨 */
  phase: 'off' | 'busy' | 'idle'
  repo?: string
  at?: string
  error?: string
}
let status: SyncStatus = { phase: 'off' }
const listeners = new Set<(s: SyncStatus) => void>()
const show = (s: SyncStatus) => { status = s; listeners.forEach(f => f(s)) }
export const syncStatus = () => status
export function watchSync(f: (s: SyncStatus) => void) {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

const readToken = () => { try { return localStorage.getItem(TOKEN) ?? '' } catch { return '' } }

/** 이 PC의 로컬 서버가 이미 연결할 수 있는 저장소. 폰이나 배포한 화면에서는 '' */
export async function localRepo(): Promise<string> {
  if (!usesFolder()) return ''
  try { return ((await (await fetch('/github/status', { headers: { 'x-settleup': '1' } })).json()) as { repo?: string }).repo ?? '' } catch { return '' }
}

async function apiFor(repo: string): Promise<Api> {
  const token = readToken()
  if (token) return directApi(repo, token)
  if (usesFolder()) {
    if (await localRepo() === repo) return localApi
    throw new SyncError('이 PC의 깃허브 로그인을 쓸 수 없어요. 키를 넣어 다시 연결하세요')
  }
  throw new SyncError('깃허브 키를 넣어 다시 연결하세요')
}

let running: Promise<void> | null = null
let again = false
/** 한 번에 하나씩만 맞춘다. 맞추는 동안 또 부르면 끝난 뒤 한 번 더 한다. */
export function syncNow(): Promise<void> {
  if (running) { again = true; return running }
  running = (async () => {
    do { again = false; await run() } while (again)
  })().finally(() => { running = null })
  return running
}

async function run() {
  const local = await backend()
  const state = await local.getState()
  if (!state?.repo) return show({ phase: 'off' })
  const { repo } = state
  show({ phase: 'busy', repo, at: state.at })
  try {
    const job = async () => {
      const fresh = (await local.getState()) ?? state
      if (fresh.repo !== repo) return fresh
      const done = await syncOnce(local, github(await apiFor(repo)), fresh)
      await local.putState(done.state)
      if (done.pulled) dispatchEvent(new Event(SYNCED))
      return done.state
    }
    // 같은 브라우저의 다른 탭과 겹치지 않게 한다
    const done = await (navigator.locks ? navigator.locks.request('settleup-sync', job) : job()) as SyncState
    show(done.repo ? { phase: 'idle', repo, at: done.at } : { phase: 'off' })
  } catch (e) {
    show({ phase: 'idle', repo, at: state.at, error: e instanceof Error ? e.message : '맞추지 못했어요' })
  }
}

export async function connect(repo: string, token = ''): Promise<void> {
  const name = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '')
  if (!REPO.test(name)) throw new SyncError('저장소는 이름/저장소 모양으로 적어 주세요')
  const key = token.trim()
  await github(key ? directApi(name, key) : await apiFor(name)).head() // 연결되는지, 비공개인지 먼저 확인한다
  if (key) localStorage.setItem(TOKEN, key)
  const local = await backend()
  const before = await local.getState()
  await local.putState(before?.repo === name ? before : { ...EMPTY, repo: name })
  await syncNow()
}

/** 이 기기에서만 연결을 끊는다. 여행 기록과 저장소의 내용은 그대로 둔다. */
export async function disconnect(): Promise<void> {
  try { localStorage.removeItem(TOKEN) } catch { /* 저장된 것도 없다 */ }
  await (await backend()).putState(EMPTY)
  show({ phase: 'off' })
}

/** 앱을 열 때, 고친 뒤 잠시 지나서, 다시 화면을 볼 때 저절로 맞춘다. */
export function startSync() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(syncNow, ms) }
  addEventListener(CHANGED, () => later(6000))
  addEventListener('online', () => later(500))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (timer) later(0) } else later(500)
  })
  later(0)
}
