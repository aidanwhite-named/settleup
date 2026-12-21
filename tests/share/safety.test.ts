import 'fake-indexeddb/auto'
import { safePhotoUrl } from '../../src/ui/MapView'
import { publishShare } from '../../src/share/client'
import { removeTrip } from '../../src/store/tripOps'
import { getTrip, saveTrip } from '../../src/store/db'
import { newTrip } from '../../src/model/types'

afterEach(() => vi.unstubAllGlobals())

test('safePhotoUrl only allows image data urls and blob urls', () => {
  expect(safePhotoUrl('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA')
  expect(safePhotoUrl('blob:http://x/123')).toBe('blob:http://x/123')
  expect(safePhotoUrl('javascript:alert(1)')).toBe('')
  expect(safePhotoUrl('data:text/html;base64,AAAA')).toBe('')
})

test('failed upload does not mark the trip as shared', async () => {
  const t = newTrip('a', '2027-01-01', '2027-01-01', ['a'])
  await saveTrip(t)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 413 })))
  await expect(publishShare(t)).rejects.toThrow('사진이 너무 많아')
  expect((await getTrip(t.id))!.share).toBeUndefined()
})

test('removeTrip takes the share down first and keeps the trip if that fails', async () => {
  const t = { ...newTrip('b', '2027-01-01', '2027-01-01', ['a']), share: { id: 'abcdefghijklmnop1234', token: 'k' } }
  await saveTrip(t)
  await expect(removeTrip(t, async () => { throw new Error('인터넷에 연결된 뒤 다시 시도하세요') })).rejects.toThrow('인터넷')
  expect(await getTrip(t.id)).toBeTruthy()
  const unpublish = vi.fn(async (x: any) => x)
  await removeTrip(t, unpublish)
  expect(unpublish).toHaveBeenCalledTimes(1)
  expect(await getTrip(t.id)).toBeUndefined()
})
