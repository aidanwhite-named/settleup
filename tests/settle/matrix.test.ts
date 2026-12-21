import { settlementMatrix } from '../../src/settle/matrix'
import { entry } from './helpers'

const members = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
const entries = [
  entry({ amount: 36000, payerId: 'a', category: 'meal' }),
  entry({ amount: 4429, payerId: 'a', category: 'transport' }),
  entry({ amount: 18000, payerId: 'c', category: 'meal', participantIds: ['b', 'c'] }),
  entry({ amount: 15000, payerId: 'b', category: 'ticket' }),
  entry({ amount: 30000, payerId: 'b', category: 'meal', items: [{ id: 'i', name: '맥주', amount: 9000, participantIds: ['a', 'b'] }] }),
]

test('each row category sum equals that person share', () => {
  const m = settlementMatrix(members, entries)
  for (const r of m.rows) expect(Object.values(r.byCategory).reduce((x, y) => x + y, 0)).toBe(r.share)
  expect(m.rows.find(r => r.memberId === 'a')!.byCategory.transport).toBe(1477)
})

test('total row balances out', () => {
  const m = settlementMatrix(members, entries)
  const total = entries.reduce((s, e) => s + e.amount, 0)
  expect(m.total.share).toBe(total)
  expect(m.total.paid).toBe(total)
  expect(m.total.balance).toBe(0)
  expect(m.total.byCategory).toEqual({ meal: 84000, lodging: 0, flight: 0, ticket: 15000, transport: 4429, etc: 0 })
  expect(m.hasPersonal).toBe(false)
})

test('personal spend shows up only in the personal column', () => {
  const m = settlementMatrix(members, [...entries, entry({ amount: 7000, payerId: 'c', personal: true, category: 'etc' })])
  expect(m.hasPersonal).toBe(true)
  const c = m.rows.find(r => r.memberId === 'c')!
  expect(c.personal).toBe(7000)
  expect(c.byCategory.etc).toBe(0)
  expect(m.total.personal).toBe(7000)
})

test('with two cars each driver paid for one car', () => {
  const move = { from: { name: 'x' }, to: { name: 'y' }, waypoints: [], include: { toll: true, fuel: true }, drivers: ['a', 'b'] }
  const m = settlementMatrix(members, [entry({ amount: 30000, payerId: 'a', participantIds: ['a', 'b', 'c'], move })])
  expect(m.rows.map(r => [r.paid, r.share, r.balance])).toEqual([[15000, 10000, 5000], [15000, 10000, 5000], [0, 10000, -10000]])
  const same = settlementMatrix(members, [entry({ amount: 30001, payerId: 'a', participantIds: ['a', 'b', 'c'], move: { ...move, drivers: ['a', 'a'] } })])
  expect(same.rows[0].paid).toBe(30001)
  expect(same.total.paid).toBe(30001)
})
