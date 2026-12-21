import { newDayTrip, newTrip, type Trip } from '../../src/model/types'
import { syncOnce } from '../../src/sync/engine'
import { mergeRecord } from '../../src/sync/merge'
import { entry } from '../settle/helpers'
import { device, hub } from './fakes'

const trip = (id: string): Trip => ({ ...newTrip('제주', '2027-01-10', '2027-01-11', ['민수', '지연']), id })
const photo = (id: string) => ({ id, type: 'image/jpeg', buf: new Uint8Array([1, 2, 255]).buffer })

async function pair() {
  const pc = device(), phone = device(), h = hub()
  const sync = async (d: typeof pc) => { const r = await syncOnce(d.backend, h.remote, d.state); d.state = r.state; return r }
  pc.trips.set('t', trip('t'))
  pc.entries.set('e', entry({ id: 'e', tripId: 't', amount: 1000, memo: '', photoIds: ['p'] }))
  pc.photos.set('p', photo('p'))
  await sync(pc)
  await sync(phone)
  return { pc, phone, h, sync }
}

test('records and photos reach the other device, and nothing is committed when nothing changed', async () => {
  const { pc, phone, h, sync } = await pair()
  expect(h.paths()).toEqual(['entries/e.json', 'photos/p.jpg', 'trips/t.json'])
  expect(phone.trips.get('t')).toEqual(pc.trips.get('t'))
  expect(phone.entries.get('e')!.amount).toBe(1000)
  expect(new Uint8Array(phone.photos.get('p')!.buf)).toEqual(new Uint8Array([1, 2, 255]))
  const n = h.commits()
  expect(await sync(pc)).toMatchObject({ pulled: false, pushed: false })
  expect(await sync(phone)).toMatchObject({ pulled: false, pushed: false })
  expect(h.commits()).toBe(n)
})

test('different fields changed on both devices are merged', async () => {
  const { pc, phone, sync } = await pair()
  pc.entries.set('e', { ...pc.entries.get('e')!, amount: 2000 })
  phone.entries.set('e', { ...phone.entries.get('e')!, memo: '맛있음' })
  const t = phone.trips.get('t')!
  phone.trips.set('t', { ...t, members: [...t.members, { id: 'x', name: '현우' }] })
  pc.trips.set('t', { ...t, members: [...t.members, { id: 'y', name: '수아' }] })
  await sync(pc); await sync(phone); await sync(pc)
  for (const d of [pc, phone]) {
    expect(d.entries.get('e')).toMatchObject({ amount: 2000, memo: '맛있음' })
    expect(d.trips.get('t')!.members.map(m => m.name).sort()).toEqual(['민수', '수아', '지연', '현우'])
  }
})

test('deleting carries over with its photos, but an edit made elsewhere wins over a delete', async () => {
  const { pc, phone, h, sync } = await pair()
  pc.entries.delete('e'); pc.photos.delete('p')
  await sync(pc); await sync(phone)
  expect(phone.entries.size + phone.photos.size).toBe(0)
  expect(h.paths()).toEqual(['trips/t.json'])

  pc.entries.set('f', entry({ id: 'f', tripId: 't', amount: 1 }))
  await sync(pc); await sync(phone)
  pc.entries.delete('f')
  phone.entries.set('f', { ...phone.entries.get('f')!, amount: 5 })
  await sync(pc); await sync(phone); await sync(pc)
  expect(pc.entries.get('f')!.amount).toBe(5)
})

test('a deleted trip takes its expenses with it on every device', async () => {
  const { pc, phone, h, sync } = await pair()
  phone.entries.set('e', { ...phone.entries.get('e')!, amount: 9 })
  phone.entries.set('n', entry({ id: 'n', tripId: 't' }))
  pc.trips.clear(); pc.entries.clear(); pc.photos.clear()
  await sync(pc); await sync(phone)
  expect(phone.trips.size + phone.entries.size + phone.photos.size).toBe(0)
  expect(h.paths()).toEqual([])
})

test('an upload that loses the race starts over from the newer state', async () => {
  const { pc, phone, h, sync } = await pair()
  pc.entries.set('a', entry({ id: 'a', tripId: 't' }))
  phone.entries.set('b', entry({ id: 'b', tripId: 't' }))
  h.remote.beforeCommit = async () => { await sync(phone) }
  await sync(pc)
  expect([...pc.entries.keys()].sort()).toEqual(['a', 'b', 'e'])
  expect(h.paths().filter(p => p.startsWith('entries'))).toHaveLength(3)
})

test('an edit made while syncing is kept and goes up next time', async () => {
  const { pc, phone, h, sync } = await pair()
  pc.entries.set('e', { ...pc.entries.get('e')!, amount: 2 })
  phone.entries.set('e', { ...phone.entries.get('e')!, memo: 'm' })
  await sync(phone)
  h.remote.beforeCommit = async () => { pc.entries.set('e', { ...pc.entries.get('e')!, amount: 3 }) }
  await sync(pc)
  expect(pc.entries.get('e')!.amount).toBe(3)
  await sync(pc); await sync(phone)
  expect(phone.entries.get('e')).toMatchObject({ amount: 3, memo: 'm' })
})

test('an untouched new trip stays on the device; a damaged remote file stops the sync', async () => {
  const { phone, h, sync } = await pair()
  const blank = newDayTrip()
  phone.trips.set(blank.id, blank)
  expect((await sync(phone)).pushed).toBe(false)
  expect(phone.trips.has(blank.id)).toBe(true)
  h.put('entries/e.json', '{broken')
  await expect(sync(phone)).rejects.toThrow('읽지 못했어요')
  expect(phone.entries.has('e')).toBe(true)
})

test('merging keeps a place whole instead of mixing two', () => {
  const base = { id: '1', place: { name: 'a' }, tags: ['x', 'y'] }
  const r = mergeRecord<object>(base, { ...base, place: { name: 'b' }, tags: ['x'] }, { ...base, place: { name: 'c', lat: 1 }, tags: ['x', 'y', 'z'] })
  expect(r).toEqual({ id: '1', place: { name: 'b' }, tags: ['x', 'z'] })
})
