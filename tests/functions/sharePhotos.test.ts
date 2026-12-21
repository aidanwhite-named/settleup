import { onRequestDelete as stopShare, onRequestPut } from '../../functions/api/share/[id]'
import { onRequestGet as list, onRequestPost as post } from '../../functions/api/share-photos/[id]/index'
import { onRequestDelete as remove, onRequestGet as read } from '../../functions/api/share-photos/[id]/[photo]'
import { fakeKV } from './kv'

const ID = 'abcdefghijklmnop1234'
const ME = 'guest-token-aaaaaaaa', OTHER = 'guest-token-bbbbbbbb'
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1, 2])
const setup = async () => {
  const env = { SHARES: fakeKV() }
  const ctx = (method: string, headers: Record<string, string> = {}, o: { body?: BodyInit; photo?: string; query?: string; origin?: string } = {}) => ({
    request: new Request(`https://x.test/api/x${o.query ?? ''}`, { method, headers: { origin: o.origin ?? 'https://x.test', ...headers }, body: o.body }),
    env, params: { id: ID, photo: o.photo ?? '' },
  }) as any
  await onRequestPut(ctx('PUT', { 'x-edit-token': 'owner' }, { body: '{"version":1,"trip":{"members":[]},"entries":[],"photos":{}}' }))
  const upload = (token = ME, o = {}) => post(ctx('POST', { 'x-guest-token': token }, { body: JPEG, query: '?kind=trip', ...o }))
  return { env, ctx, upload }
}

test('anyone with the link can add a photo that everyone sees; only its uploader or the owner removes it', async () => {
  const { ctx, upload } = await setup()
  const res = await upload()
  expect(res.status).toBe(201)
  const { id } = await res.json() as { id: string }
  expect(await (await list(ctx('GET', { 'x-guest-token': ME }))).json()).toEqual([{ id, kind: 'trip', mine: true }])
  expect(await (await list(ctx('GET', { 'x-guest-token': OTHER }))).json()).toEqual([{ id, kind: 'trip', mine: false }])
  expect(await (await list(ctx('GET'))).json()).toEqual([{ id, kind: 'trip', mine: false }])
  const got = await read(ctx('GET', {}, { photo: id }))
  expect(got.headers.get('content-type')).toBe('image/jpeg')
  expect(new Uint8Array(await got.arrayBuffer())).toEqual(JPEG)

  expect((await remove(ctx('DELETE', { 'x-guest-token': OTHER }, { photo: id }))).status).toBe(403)
  expect((await remove(ctx('DELETE', {}, { photo: id }))).status).toBe(403)
  expect((await remove(ctx('DELETE', { 'x-guest-token': ME }, { photo: id, origin: 'https://evil.test' }))).status).toBe(403)
  expect((await remove(ctx('DELETE', { 'x-guest-token': ME }, { photo: id }))).status).toBe(204)
  expect((await read(ctx('GET', {}, { photo: id }))).status).toBe(404)
  const second = await (await upload()).json() as { id: string }
  expect((await remove(ctx('DELETE', { 'x-edit-token': 'owner' }, { photo: second.id }))).status).toBe(204)
})

test('refuses other sites, other files, big files, unknown kinds and links', async () => {
  const { env, upload } = await setup()
  expect((await upload(ME, { origin: 'https://evil.test' })).status).toBe(403)
  expect((await upload(ME, { body: '<svg onload=alert(1)>' })).status).toBe(400)
  expect((await upload(ME, { query: '?kind=other' })).status).toBe(400)
  expect((await upload('')).status).toBe(400)
  expect((await upload(ME, { body: new Uint8Array(3 * 1024 * 1024 + 1) })).status).toBe(413)
  await env.SHARES.delete(`tok:${ID}`)
  expect((await upload()).status).toBe(404)
})

test('stops at 100 photos, and stopping the share removes them all', async () => {
  const { env, ctx, upload } = await setup()
  for (let i = 0; i < 100; i++) expect((await upload()).status).toBe(201)
  expect((await upload()).status).toBe(409)
  expect((await stopShare(ctx('DELETE', { 'x-edit-token': 'owner' }))).status).toBe(204)
  expect(env.SHARES.size()).toBe(0)
})
