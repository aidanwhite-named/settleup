import 'fake-indexeddb/auto'
import { saveTrip, listTrips, saveEntry, listEntries, deleteTrip, savePhoto, getPhoto, deleteEntry } from '../../src/store/db'
import { newTrip } from '../../src/model/types'
import { entry } from '../settle/helpers'

test('listEntries returns entries of a trip ordered by time', async () => {
  const t = newTrip('제주', '2027-01-10', '2027-01-12', ['a'])
  await saveTrip(t)
  await saveEntry(entry({ id: 'e2', tripId: t.id, at: '2027-01-10T18:00' }))
  await saveEntry(entry({ id: 'e1', tripId: t.id, at: '2027-01-10T09:00' }))
  await saveEntry(entry({ id: 'x', tripId: 'other' }))
  expect((await listEntries(t.id)).map(e => e.id)).toEqual(['e1', 'e2'])
  expect((await listTrips()).some(x => x.id === t.id)).toBe(true)
})

test('deleteTrip removes its entries and photos', async () => {
  const t = newTrip('부산', '2027-02-01', '2027-02-02', ['a'])
  await saveTrip(t)
  const pid = await savePhoto(new Blob(['img'], { type: 'image/jpeg' }))
  await saveEntry(entry({ id: 'd1', tripId: t.id, photoIds: [pid] }))
  await deleteTrip(t.id)
  expect(await listEntries(t.id)).toEqual([])
  expect(await getPhoto(pid)).toBeUndefined()
})

test('deleteEntry removes its photos', async () => {
  const pid = await savePhoto(new Blob(['img']))
  await saveEntry(entry({ id: 'd2', tripId: 'z', photoIds: [pid] }))
  await deleteEntry('d2')
  expect(await getPhoto(pid)).toBeUndefined()
})
