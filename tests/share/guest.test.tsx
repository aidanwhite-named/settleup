import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { onRequestDelete as stopShare, onRequestPut as putShare } from '../../functions/api/share/[id]'
import { onRequestGet as readShare } from '../../functions/api/share-data/[id]'
import { onRequestGet as list, onRequestPost as post } from '../../functions/api/share-photos/[id]/index'
import { onRequestDelete as remove, onRequestGet as read } from '../../functions/api/share-photos/[id]/[photo]'
import { newTrip } from '../../src/model/types'
import { publishShare } from '../../src/share/client'
import { pullGuestPhotos } from '../../src/share/guest'
import { buildSnapshot } from '../../src/share/snapshot'
import { blobToArrayBuffer, getPhoto, getTrip, saveTrip } from '../../src/store/db'
import { SharePage } from '../../src/ui/SharePage'
import { TripDetail } from '../../src/ui/TripDetail'
import { fakeKV } from '../functions/kv'

vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))
vi.mock('../../src/photo/resize', () => ({ resizeImage: async (f: File) => f }))
URL.createObjectURL = () => 'blob:x'
URL.revokeObjectURL = () => {}

const jpg = (n: number) => new File([new Uint8Array([0xff, 0xd8, 0xff, n])], `${n}.jpg`, { type: 'image/jpeg' })
let kv: ReturnType<typeof fakeKV>

/** 화면의 요청을 실제 서버 코드로 넘긴다 */
beforeEach(() => {
  kv = fakeKV()
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    const url = new URL(path, 'https://x.test')
    const [, , api, id, photo] = url.pathname.split('/')
    const body = init.body instanceof Blob ? await blobToArrayBuffer(init.body) : init.body
    const ctx = { request: new Request(url, { method, headers: { origin: url.origin, ...init.headers as Record<string, string> }, body }), env: { SHARES: kv }, params: { id, photo } } as any
    const run = api === 'share' ? (method === 'PUT' ? putShare : stopShare)
      : api === 'share-data' ? readShare
      : photo ? (method === 'DELETE' ? remove : read) : (method === 'POST' ? post : list)
    const res: any = await run(ctx)
    res.blob = async () => new Blob([await res.arrayBuffer()], { type: res.headers.get('content-type') })
    return res
  })
})
afterEach(() => vi.unstubAllGlobals())

const shareTrip = async () => {
  const t = newTrip('나들이', '2027-04-10', '2027-04-10', ['민수'])
  await saveTrip(t)
  return publishShare(t)
}
const guestAdds = async (id: string, n: number) => {
  const view = render(<SharePage id={id} />)
  fireEvent.change(await screen.findByLabelText('여행 사진 올리기'), { target: { files: Array.from({ length: n }, (_, i) => jpg(i)) } })
  await screen.findByRole('button', { name: `${n}번째 여행 사진 크게 보기` })
  return view
}

test('a photo added on the shared page enters the trip once, and stays out after the owner removes it', async () => {
  const t = await shareTrip()
  ;(await guestAdds(t.share!.id, 2)).unmount()

  render(<TripDetail tripId={t.id} go={() => {}} />)
  await screen.findByRole('button', { name: '2번째 여행 사진 크게 보기' })
  const photos = (await getTrip(t.id))!.photos!
  expect(photos.map(p => [p.kind, p.guest])).toEqual([['trip', t.share!.id], ['trip', t.share!.id]])
  expect(await getPhoto(photos[0].id)).toBeTruthy()
  expect(await pullGuestPhotos(t.id)).toBe(false)
  // 공유 화면이 직접 불러오므로 공유 내용에는 두 번 넣지 않는다
  expect((await buildSnapshot(t.id, async b => b)).trip.photos).toEqual([])

  fireEvent.click(screen.getByRole('button', { name: '1번째 여행 사진 크게 보기' }))
  const before = kv.list
  fireEvent.click(screen.getByRole('button', { name: '이 사진 지우기' }))
  await waitFor(async () => expect((await getTrip(t.id))!.photos).toHaveLength(1))
  expect((await before({ prefix: 'guest:' })).keys).toHaveLength(1)
  expect((await getTrip(t.id))!.removedGuests).toEqual([photos[0].id])
})

test('a removed photo does not come back while the server list is still old', async () => {
  const t = await shareTrip()
  ;(await guestAdds(t.share!.id, 1)).unmount()
  const id = (await kv.list({ prefix: 'guest:' })).keys[0].name.split(':')[2]
  await saveTrip({ ...t, removedGuests: [id] })
  expect(await pullGuestPhotos(t.id)).toBe(false)
  expect((await getTrip(t.id))!.photos).toBeUndefined()
})

test('guests remove only their own photos', async () => {
  const t = await shareTrip()
  const mine = await guestAdds(t.share!.id, 1)
  fireEvent.click(screen.getByRole('button', { name: '1번째 여행 사진 크게 보기' }))
  expect(screen.getByRole('button', { name: '이 사진 지우기' })).toBeTruthy()
  mine.unmount()
  localStorage.removeItem('settleup:guest') // 다른 사람의 기기
  render(<SharePage id={t.share!.id} />)
  fireEvent.click(await screen.findByRole('button', { name: '1번째 여행 사진 크게 보기' }))
  expect(screen.queryByRole('button', { name: '이 사진 지우기' })).toBeNull()
})

test('stopping the share first brings in the photos, and they are part of the next share', async () => {
  const t = await shareTrip()
  render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: '공유' }))
  const guest = await guestAdds(t.share!.id, 1)
  guest.unmount()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: '공유 중지' }))
  await waitFor(async () => expect((await getTrip(t.id))!.share).toBeUndefined())
  expect((await getTrip(t.id))!.photos).toHaveLength(1)
  expect(kv.size()).toBe(0)
  expect((await buildSnapshot(t.id, async b => b)).trip.photos).toHaveLength(1)
})
