/** 깃허브의 비공개 저장소를 파일 보관함으로 쓴다. 브라우저에 git이 없으므로 깃허브 API로 커밋한다. */
export interface Remote {
  /** 지금 커밋과, 파일 경로 → 내용 번호(sha) */
  head(): Promise<{ commit: string; tree: string; files: Map<string, string> }>
  read(sha: string): Promise<Uint8Array>
  write(data: Uint8Array): Promise<string>
  /** 그 사이 다른 기기가 올렸으면 false */
  commit(from: { commit: string; tree: string }, changes: Map<string, string | null>, message: string): Promise<boolean>
}

export class SyncError extends Error {}

export type Api = (path: string, init?: { method?: string; body?: string }) => Promise<Response>

export const REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/

/** 폰: 깃허브에 바로 묻는다 */
export const directApi = (repo: string, token: string): Api => (path, init = {}) =>
  fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
  })

/** 이 PC: 깃허브 로그인 정보를 화면에 내주지 않고 로컬 서버가 대신 묻는다 */
export const localApi: Api = (path, init = {}) =>
  fetch(`/github/repo${path}`, { ...init, cache: 'no-store', headers: { 'x-settleup': '1' } })

function encode(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return btoa(s)
}
const decode = (text: string) => Uint8Array.from(atob(text.replace(/\s/g, '')), c => c.charCodeAt(0))

export function github(api: Api, branch = 'main'): Remote {
  const ask = async (path: string, init?: { method?: string; body?: string }) => {
    let res: Response
    try { res = await api(path, init) } catch { throw new SyncError('인터넷에 연결되면 다시 맞춰요') }
    if (res.status === 401) throw new SyncError('깃허브 키가 맞지 않거나 기한이 지났어요. 새 키로 다시 연결하세요')
    if (res.status === 404) throw new SyncError('저장소를 찾지 못했어요. 이름과 키의 권한(Contents: Read and write)을 확인하세요')
    if (res.status === 403 || res.status === 429) throw new SyncError('깃허브가 요청을 거절했어요. 키의 권한을 확인하거나 잠시 뒤 다시 하세요')
    return res
  }
  const json = async (path: string, body?: unknown): Promise<any> => {
    const res = await ask(path, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) })
    if (!res.ok) throw new SyncError(`깃허브와 맞추지 못했어요 (${res.status})`)
    return res.json()
  }
  let checked = false
  return {
    async head() {
      // 영수증과 얼굴 사진이 들어가므로 공개 저장소에는 절대 올리지 않는다. 중간에 공개로 바뀌었을 수도 있어 매번 확인한다
      if ((await json('')).private !== true) throw new SyncError('공개 저장소라서 올리지 않았어요. 비공개 저장소로 연결하세요')
      checked = true
      const commit = (await json(`/git/ref/heads/${branch}`)).object.sha
      const tree = (await json(`/git/commits/${commit}`)).tree.sha
      const list = await json(`/git/trees/${tree}?recursive=1`)
      if (list.truncated) throw new SyncError('기록이 너무 많아 한 번에 맞출 수 없어요')
      return { commit, tree, files: new Map(list.tree.filter((f: { type: string }) => f.type === 'blob').map((f: { path: string; sha: string }) => [f.path, f.sha])) }
    },
    read: async sha => decode((await json(`/git/blobs/${sha}`)).content),
    async write(data) {
      if (!checked) throw new SyncError('비공개 저장소인지 확인하지 못했어요')
      return (await json('/git/blobs', { content: encode(data), encoding: 'base64' })).sha
    },
    async commit(from, changes, message) {
      const tree = await json('/git/trees', { base_tree: from.tree, tree: [...changes].map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })) })
      const made = await json('/git/commits', { message, tree: tree.sha, parents: [from.commit] })
      const res = await ask(`/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: made.sha, force: false }) })
      if (res.status === 409 || res.status === 422) return false
      if (!res.ok) throw new SyncError(`깃허브와 맞추지 못했어요 (${res.status})`)
      return true
    },
  }
}
