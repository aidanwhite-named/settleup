// 이 PC에서 실행할 때 깃허브의 비공개 저장소와 기록을 맞춘다. 로그인 정보는 여기서만 쓰고 화면에는 내주지 않는다.
//   .dev.vars의 SYNC_REPO=이름/저장소, 키는 `gh auth login`을 한 PC면 그대로 쓰고 아니면 SYNC_TOKEN=키
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { allowed, readBody } from './folderStore.mjs'

const REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/
const SHA = '[0-9a-f]{40}'
// 맞추는 데 쓰는 요청만 넘긴다. 저장소 삭제나 설정 변경, 다른 저장소는 부를 수 없다
const ROUTES = [
  ['GET', /^$/],
  ['GET', /^\/git\/ref\/heads\/main$/],
  ['PATCH', /^\/git\/refs\/heads\/main$/],
  ['GET', new RegExp(`^/git/(commits|blobs)/${SHA}$`)],
  ['GET', new RegExp(`^/git/trees/${SHA}\\?recursive=1$`)],
  ['POST', /^\/git\/(blobs|trees|commits)$/],
]
export const permitted = (method, url) => ROUTES.some(([m, r]) => m === method && r.test(url))

const askGh = () => new Promise(done => execFile('gh', ['auth', 'token'], { windowsHide: true }, (e, out) => done(e ? '' : out.trim())))
// 요청마다 gh를 켜면 느리므로 잠깐 기억해 둔다
let kept = { at: 0, token: Promise.resolve('') }
async function ghToken() {
  if (Date.now() - kept.at > 60_000) kept = { at: Date.now(), token: askGh() }
  const token = await kept.token
  if (!token) kept.at = 0
  return token
}

export function createGithubHandler({ settings, token = ghToken, request = fetch }) {
  return async function handle(req, res) {
    const send = (status, body) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(body)
    }
    try {
      if (!allowed(req)) return send(403, '{}')
      const { SYNC_REPO: repo = '', SYNC_TOKEN = '' } = await settings()
      const key = REPO.test(repo) ? SYNC_TOKEN || await token() : ''
      if (req.url === '/status' && req.method === 'GET') return send(200, JSON.stringify({ repo: key ? repo : '' }))
      const rest = req.url.startsWith('/repo') ? req.url.slice('/repo'.length) : null
      if (rest === null || !permitted(req.method, rest)) return send(400, '{}')
      if (!key) return send(401, '{}')
      const body = req.method === 'GET' ? undefined : await readBody(req)
      const out = await request(`https://api.github.com/repos/${repo}${rest}`, {
        method: req.method, body,
        headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'settleup' },
      })
      return send(out.status, await out.text())
    } catch (e) {
      console.error('[settleup] 깃허브 연결 오류:', e.message)
      send(e.status ?? 503, '{}')
    }
  }
}

export function githubProxy(root) {
  const settings = async () => {
    const text = await fs.readFile(path.join(root, '.dev.vars'), 'utf8').catch(() => '')
    return Object.fromEntries([...text.matchAll(/^\s*(SYNC_REPO|SYNC_TOKEN)\s*=\s*"?([^"\r\n]+?)"?\s*$/gm)].map(m => [m[1], m[2]]))
  }
  return {
    name: 'settleup-github',
    apply: 'serve',
    configureServer(server) { server.middlewares.use('/github', createGithubHandler({ settings })) },
  }
}
