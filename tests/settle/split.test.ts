import { splitEven, entryShares } from '../../src/settle/split'
import { entry } from './helpers'

test('splitEven gives leftover won to the front of the list', () => {
  expect(splitEven(10000, ['a', 'b', 'c'])).toEqual({ a: 3334, b: 3333, c: 3333 })
})

test('entryShares splits items among their participants and the rest evenly', () => {
  const e = entry({
    amount: 30000,
    items: [
      { id: '1', name: '맥주', amount: 9000, participantIds: ['a', 'b'] },
      { id: '2', name: '파스타', amount: 15000, participantIds: ['a', 'b', 'c'] },
    ],
  })
  expect(entryShares(e)).toEqual({ a: 11500, b: 11500, c: 7000 })
})

test('entryShares without items equals splitEven', () => {
  const e = entry({ amount: 10001, participantIds: ['b', 'c'] })
  expect(entryShares(e)).toEqual(splitEven(10001, ['b', 'c']))
})

test('personal entry has no shares', () => {
  expect(entryShares(entry({ amount: 5000, personal: true }))).toEqual({})
})
