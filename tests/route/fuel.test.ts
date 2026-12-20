import { fuelCost } from '../../src/route/fuel'

test('fuelCost rounds km / kmPerL * price', () => {
  expect(fuelCost(32000, 1700, 12)).toBe(4533)
})
