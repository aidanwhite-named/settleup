import { summarize, minimizeTransfers, type PersonSummary } from '../../src/settle/settle'
import { entry } from './helpers'

const members = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]

test('personal entries only count as the payer personal spend', () => {
  const s = summarize(members, [
    entry({ amount: 9000, payerId: 'a' }),
    entry({ amount: 4000, payerId: 'b', personal: true, category: 'etc' }),
  ])
  expect(s.total).toBe(9000)
  const b = s.people.find(p => p.memberId === 'b')!
  expect(b).toEqual({ memberId: 'b', share: 3000, paid: 0, balance: -3000, personal: 4000 })
  expect(s.byCategory).toEqual({ meal: 9000, lodging: 0, flight: 0, ticket: 0, transport: 0, etc: 0 })
})

test('shares add up to total and balances to zero', () => {
  const s = summarize(members, [
    entry({ amount: 10000, payerId: 'a' }),
    entry({ amount: 7777, payerId: 'c', participantIds: ['a', 'c'] }),
    entry({ amount: 30000, payerId: 'b', items: [{ id: 'i', name: '맥주', amount: 9000, participantIds: ['a', 'b'] }] }),
  ])
  expect(s.people.reduce((x, p) => x + p.share, 0)).toBe(s.total)
  expect(s.people.reduce((x, p) => x + p.balance, 0)).toBe(0)
})

const p = (memberId: string, balance: number): PersonSummary => ({ memberId, share: 0, paid: 0, balance, personal: 0 })

test('minimizeTransfers pays the biggest creditor from the biggest debtor first', () => {
  expect(minimizeTransfers([p('a', 20000), p('b', -5000), p('c', -15000)])).toEqual([
    { from: 'c', to: 'a', amount: 15000 },
    { from: 'b', to: 'a', amount: 5000 },
  ])
})

test('minimizeTransfers returns nothing when everyone is even', () => {
  expect(minimizeTransfers([p('a', 0), p('b', 0)])).toEqual([])
})
