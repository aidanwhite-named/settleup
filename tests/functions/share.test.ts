import { onRequestPut, onRequestDelete } from '../../functions/api/share/[id]'
import { onRequestGet as getData } from '../../functions/api/share-data/[id]'

function fakeKV() {
  const m = new Map<string, string>()
  return { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => { m.set(k, v) }, delete: async (k: string) => { m.delete(k) } }
}
const ID = 'abcdefghijklmnop1234'
function ctx(method: string, token: string | null, body = '{"version":1,"trip":{"members":[]},"entries":[],"photos":{}}', env = { SHARES: fakeKV() }) {
  const headers: Record<string, string> = { 'content-type': 'application/json', origin: 'https://x.test' }
  if (token) headers['x-edit-token'] = token
  return { request: new Request('https://x.test/api/share/' + ID, { method, headers, body: method === 'PUT' ? body : undefined }), env, params: { id: ID } } as any
}

test('share lifecycle with edit token', async () => {
  const env = { SHARES: fakeKV() }
  expect((await onRequestPut(ctx('PUT', 'tok', '{"version":1,"trip":{"members":[]},"entries":[],"photos":{}}', env))).status).toBe(201)
  expect((await onRequestPut(ctx('PUT', 'tok', '{"version":1,"trip":{"members":[]},"entries":[],"photos":{},"x":2}', env))).status).toBe(200)
  expect((await onRequestPut(ctx('PUT', 'other', '{"version":1,"trip":{"members":[]},"entries":[],"photos":{}}', env))).status).toBe(403)
  const got = await getData(ctx('GET', null, '', env))
  expect(got.status).toBe(200)
  expect(await got.json()).toMatchObject({ version: 1, x: 2 })
  expect((await onRequestDelete(ctx('DELETE', 'other', '', env))).status).toBe(403)
  expect((await onRequestDelete(ctx('DELETE', 'tok', '', env))).status).toBe(204)
  expect((await getData(ctx('GET', null, '', env))).status).toBe(404)
})

test('missing token is 401', async () => {
  expect((await onRequestPut(ctx('PUT', null))).status).toBe(401)
})

test('body over 20MB is 413', async () => {
  const big = '{"version":1,"p":"' + 'a'.repeat(20 * 1024 * 1024) + '"}'
  expect((await onRequestPut(ctx('PUT', 'tok', big))).status).toBe(413)
})

test('invalid json is 400', async () => {
  expect((await onRequestPut(ctx('PUT', 'tok', 'not json'))).status).toBe(400)
})
