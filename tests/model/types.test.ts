import { newTrip } from '../../src/model/types'

test('newTrip sets defaults and member ids', () => {
  const t = newTrip('제주', '2027-01-10', '2027-01-12', ['민수', '지연'])
  expect(t.members.map(m => m.name)).toEqual(['민수', '지연'])
  expect(new Set(t.members.map(m => m.id)).size).toBe(2)
  expect(t.fuelPricePerL).toBe(1700)
  expect(t.kmPerL).toBe(12)
})
