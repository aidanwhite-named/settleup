// @vitest-environment node
import http from 'node:http'
import { createGithubHandler, permitted } from '../../server/githubProxy.mjs'

test('only the calls needed for syncing are passed on, and the key is never shown', async () => {
  const sha = 'a'.repeat(40)
  expect(permitted('GET', '')).toBe(true)
  expect(permitted('GET', `/git/trees/${sha}?recursive=1`)).toBe(true)
  for (const [m, u] of [['DELETE', ''], ['PATCH', ''], ['PATCH', '/git/refs/heads/other'], ['GET', '/../other'], ['POST', '/hooks'], ['GET', `/git/blobs/${sha}/../../..`]]) expect(permitted(m, u)).toBe(false)

  const request = vi.fn(async () => new Response('{"private":true}'))
  const server = http.createServer(createGithubHandler({ settings: async () => ({ SYNC_REPO: 'me/data' }), token: async () => 'SECRET', request }))
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const headers = { 'x-settleup': '1' }
  try {
    expect((await fetch(base + '/repo')).status).toBe(403)
    expect((await fetch(base + '/repo/hooks', { headers })).status).toBe(400)
    expect(request).not.toHaveBeenCalled()
    const status = await (await fetch(base + '/status', { headers })).text()
    expect(status).toBe('{"repo":"me/data"}')
    expect(await (await fetch(base + '/repo', { headers })).json()).toEqual({ private: true })
    expect(request.mock.calls[0][0]).toBe('https://api.github.com/repos/me/data')
  } finally { server.close() }
})
