import { onRequestGet as route } from '../../functions/api/route'
import { onRequestPut } from '../../functions/api/share/[id]'

const ID = 'abcdefghijklmnop1234'
function kv() {
  const m = new Map<string, string>()
  return { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => { m.set(k, v) }, delete: async (k: string) => { m.delete(k) } }
}
const put = (body: unknown, origin = 'https://x.test') =>
  onRequestPut({ request: new Request('https://x.test/api/share/' + ID, { method: 'PUT', headers: { 'x-edit-token': 't', origin }, body: JSON.stringify(body) }), env: { SHARES: kv() }, params: { id: ID } } as any)
const good = { version: 1, trip: { name: 'x', members: [] }, entries: [], photos: { p: 'data:image/jpeg;base64,AAAA' }, publishedAt: '' }

test('route relay rejects other sites', async () => {
  const req = new Request('https://x.test/api/route?origin=127,37&destination=127,37', { headers: { origin: 'https://evil.test' } })
  expect((await route({ request: req, env: { KAKAO_REST_KEY: 'k' } } as any)).status).toBe(403)
})

test('route relay rejects requests with no origin or referer', async () => {
  const req = new Request('https://x.test/api/route?origin=127,37&destination=127,37')
  expect((await route({ request: req, env: { KAKAO_REST_KEY: 'k' } } as any)).status).toBe(403)
})

test('share PUT rejects other sites', async () => {
  expect((await put(good, 'https://evil.test')).status).toBe(403)
})

test('share PUT accepts a well-formed snapshot', async () => {
  expect((await put(good)).status).toBe(201)
})

test('share PUT rejects non-image photo urls', async () => {
  expect((await put({ ...good, photos: { p: 'javascript:alert(1)' } })).status).toBe(400)
})

test('share PUT rejects snapshots without trip and entries', async () => {
  expect((await put({ version: 1 })).status).toBe(400)
})
