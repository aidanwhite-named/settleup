import { newDayTrip, newTrip } from '../../src/model/types'
import { upgradeTrip } from '../../src/store/upgrade'
import { entry } from '../settle/helpers'

const names = (t: { members: { name: string }[] }) => t.members.map(m => m.name)

test("a trip with only '나' becomes six blanks and its expenses wait for names", () => {
  const t = newTrip('x', '2027-01-10', '2027-01-10', ['나'])
  const id = t.members[0].id
  const r = upgradeTrip(t, [entry({ amount: 5000, payerId: id, participantIds: [id] })])
  expect(names(r.trip)).toEqual(['', '', '', '', '', ''])
  expect(r.trip.blankSlots).toBe(true)
  expect(r.entries[0]).toMatchObject({ amount: 5000, payerId: '', participantIds: [] })
})

test("'나' sharing expenses with others is renamed so the split stays the same", () => {
  const t = newTrip('x', '2027-01-10', '2027-01-10', ['나', '민수'])
  const ids = t.members.map(m => m.id)
  const r = upgradeTrip(t, [entry({ payerId: ids[0], participantIds: ids })])
  expect(names(r.trip)).toEqual(['1번', '민수', '', '', '', ''])
  expect(r.trip.members.slice(0, 2).map(m => m.id)).toEqual(ids)
  expect(r.entries).toEqual([])
})

test("an unused '나' next to others is blanked, and new trips need no upgrade", () => {
  expect(names(upgradeTrip(newTrip('x', '2027-01-10', '2027-01-10', ['나', '민수']), []).trip)).toEqual(['', '민수', '', '', '', ''])
  expect(newDayTrip().blankSlots).toBe(true)
})
