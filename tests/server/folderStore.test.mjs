// @vitest-environment node
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHandler } from '../../server/folderStore.mjs'

let root, server, base
beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'settleup-'))
  server = http.createServer(createHandler(root))
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})
afterAll(async () => { server.close(); await fs.rm(root, { recursive: true, force: true }) })

const call = (url, init = {}) => fetch(base + url, { ...init, headers: { 'x-settleup': '1', ...init.headers } })
const put = (url, v) => call(url, { method: 'PUT', body: JSON.stringify(v) })

test('records are saved as files, listed by trip and deleted', async () => {
  expect(await (await call('/trips')).json()).toEqual([])
  await put('/trips/t1', { id: 't1', name: '제주' })
  await Promise.all([put('/entries/e1', { id: 'e1', tripId: 't1' }), put('/entries/e2', { id: 'e2', tripId: 'other' })])
  expect(JSON.parse(await fs.readFile(path.join(root, 'trips', 't1.json'), 'utf8')).name).toBe('제주')
  expect(await (await call('/entries?trip=t1')).json()).toEqual([{ id: 'e1', tripId: 't1' }])
  await call('/trips/t1', { method: 'DELETE' })
  expect((await call('/trips/t1')).status).toBe(404)
  expect(await fs.readdir(path.join(root, 'trips'))).toEqual([])
})

test('photos keep their bytes and type', async () => {
  const bytes = new Uint8Array([1, 2, 255, 0])
  await call('/photos/p1', { method: 'PUT', body: bytes, headers: { 'content-type': 'image/png' } })
  const res = await call('/photos/p1')
  expect(res.headers.get('content-type')).toBe('image/png')
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes)
  await call('/photos/p1', { method: 'DELETE' })
  expect((await call('/photos/p1')).status).toBe(404)
})

test('requests from other sites and paths outside the folder are refused', async () => {
  expect((await fetch(base + '/trips')).status).toBe(403)
  expect((await call('/trips', { headers: { origin: 'https://evil.example' } })).status).toBe(403)
  expect((await call('/trips/..%2F..%2Fpackage')).status).toBe(400)
  expect((await put('/trips/a', { id: 'b' })).status).toBe(400)
})

test('one broken file does not hide the others', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await put('/trips/ok', { id: 'ok' })
  await fs.writeFile(path.join(root, 'trips', 'bad.json'), '{')
  expect(await (await call('/trips')).json()).toEqual([{ id: 'ok' }])
  warn.mockRestore()
})
