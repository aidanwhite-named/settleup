import { onRequestPut } from '../../functions/api/share/[id]'
import { onRequestGet as page } from '../../functions/s/[id]'
import { fakeKV } from './kv'

const ID = 'abcdefghijklmnop1234'
const HTML = '<head><title>여행 정산</title></head><body></body>'
const snap = (trip: object, photos = {}) => JSON.stringify({ version: 1, trip: { members: [], ...trip }, entries: [], photos })
const open = async (SHARES: ReturnType<typeof fakeKV>, id = ID) =>
  (await page({ request: new Request(`https://x.test/s/${id}`), env: { SHARES, ASSETS: { fetch: async () => new Response(HTML) } }, params: { id } } as any)).text()
const publish = (SHARES: ReturnType<typeof fakeKV>, body: string) =>
  onRequestPut({ request: new Request('https://x.test/api/share/' + ID, { method: 'PUT', headers: { 'x-edit-token': 't', origin: 'https://x.test' }, body }), env: { SHARES }, params: { id: ID } } as any)

test('the link preview shows the trip name and date, safely escaped', async () => {
  const kv = fakeKV()
  await publish(kv, snap({ name: '서산 "부석사" <script>$&', startDate: '2026-12-20', endDate: '2026-12-20' }))
  const html = await open(kv)
  expect(html).toContain('<meta property="og:title" content="서산 &#34;부석사&#34; &#60;script&#62;$&#38;" />')
  expect(html).toContain('<meta property="og:description" content="2026-12-20" />')
  expect(html).toContain('<meta property="og:image" content="https://x.test/icon-512.png" />')
  expect(html).not.toContain('<script>')
})

test('shares made before previews are read when small; big or unknown ones still open', async () => {
  const kv = fakeKV()
  const trip = { name: '제주', startDate: '2027-01-10', endDate: '2027-01-12' }
  await kv.put(`snap:${ID}`, snap(trip))
  expect(await open(kv)).toContain('content="2027-01-10 ~ 2027-01-12"')
  await kv.put(`snap:${ID}`, snap(trip, { p: 'a'.repeat(300 * 1024) }))
  expect(await open(kv)).toBe(HTML)
  await kv.put(`snap:${ID}`, snap({ name: 3 }))
  expect(await open(kv)).toBe(HTML)
  expect(await open(kv, 'nope')).toBe(HTML)
  expect(await open(fakeKV())).toBe(HTML)
})
