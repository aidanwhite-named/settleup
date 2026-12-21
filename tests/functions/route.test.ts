import { onRequestGet } from '../../functions/api/route'
import { okResponse } from '../route/fixture'

function ctx(query: string) {
  return { request: new Request('https://x.test/api/route?' + query, { headers: { referer: 'https://x.test/' } }), env: { KAKAO_REST_KEY: 'REST' } } as any
}

afterEach(() => vi.unstubAllGlobals())

test('relays to kakao with KakaoAK header and returns RouteResult', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(okResponse)))
  vi.stubGlobal('fetch', fetchMock)
  const res = await onRequestGet(ctx('origin=126.9,37.5&destination=127.0,37.6&waypoints=126.95,37.55'))
  expect(res.status).toBe(200)
  expect(((await res.json()) as any).distanceM).toBe(32000)
  const [url, init] = fetchMock.mock.calls[0] as any
  expect(String(url)).toContain('https://apis-navi.kakaomobility.com/v1/directions?')
  expect(String(url)).toContain('origin=126.9%2C37.5')
  expect(String(url)).toContain('priority=RECOMMEND')
  expect(init.headers.Authorization).toBe('KakaoAK REST')
})

test('missing origin is 400', async () => {
  const res = await onRequestGet(ctx('destination=127,37'))
  expect(res.status).toBe(400)
})

test('six waypoints is 400', async () => {
  const w = Array(6).fill('127,37').join('|')
  const res = await onRequestGet(ctx('origin=127,37&destination=127,37&waypoints=' + w))
  expect(res.status).toBe(400)
})

test('kakao error code becomes 422 with message', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ routes: [{ result_code: 104, result_msg: '너무 가까움' }] }))))
  const res = await onRequestGet(ctx('origin=127,37&destination=127,37'))
  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ code: 104, message: '너무 가까움' })
})
