import 'fake-indexeddb/auto'
import { newTrip } from '../../src/model/types'
import { browserBackend, copyTrips, folderBackend, STORAGE_ERROR, type Backend, type PhotoRecord } from '../../src/store/backend'
import { entry } from '../settle/helpers'

afterEach(() => vi.unstubAllGlobals())

test('browser trips are copied with entries and photos; trips already in the folder are left alone', async () => {
  const a = newTrip('옮길 여행', '2027-01-10', '2027-01-10', ['민수'])
  const b = newTrip('이미 있음', '2027-01-11', '2027-01-11', ['민수'])
  await browserBackend.put('trips', a)
  await browserBackend.put('trips', b)
  await browserBackend.put('entries', entry({ id: 'e1', tripId: a.id, photoIds: ['p1'] }))
  await browserBackend.putPhoto({ id: 'p1', type: 'image/jpeg', buf: new ArrayBuffer(2) })
  const put: string[] = []
  const to = {
    trips: async () => [b],
    put: async (_s: string, v: { id: string }) => { put.push(v.id) },
    putPhoto: async (p: PhotoRecord) => { put.push(p.id) },
  } as unknown as Backend
  expect(await copyTrips(browserBackend, to)).toBe(1)
  expect(put).toEqual(['p1', 'e1', a.id])
  expect(await browserBackend.get('trips', a.id)).toBeTruthy()
})

test('a failed folder save is reported and rejected, a missing record is not an error', async () => {
  const onError = vi.fn()
  addEventListener(STORAGE_ERROR, onError)
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
  await expect(folderBackend.put('trips', newTrip('x', '2027-01-10', '2027-01-10', []))).rejects.toThrow('저장')
  expect(onError).toHaveBeenCalledTimes(1)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  expect(await folderBackend.get('trips', 'none')).toBeUndefined()
  expect(onError).toHaveBeenCalledTimes(1)
  removeEventListener(STORAGE_ERROR, onError)
})
