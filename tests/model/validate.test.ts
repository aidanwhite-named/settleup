import { parseAmount, readAmount, validateEntry, memberUsage } from '../../src/model/validate'
import type { Trip } from '../../src/model/types'
import { entry } from '../settle/helpers'

const trip: Trip = {
  id: 't', name: 'x', startDate: '2027-01-10', endDate: '2027-01-11', fuelPricePerL: 1700, kmPerL: 12, createdAt: '',
  members: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
}

test('parseAmount accepts commas, spaces and 원', () => {
  expect(parseAmount('12,000')).toBe(12000)
  expect(parseAmount(' 12000원 ')).toBe(12000)
})

test('parseAmount rejects zero, negative, decimal, empty, text', () => {
  for (const s of ['0', '-500', '12.5', '', 'abc']) expect(parseAmount(s)).toBeNull()
})

test('readAmount treats blank and zero as no amount, text as an error', () => {
  for (const s of ['', ' ', '0', '0원']) expect(readAmount(s)).toBe(0)
  expect(readAmount('12,000')).toBe(12000)
  for (const s of ['abc', '-500', '12.5']) expect(readAmount(s)).toBeNull()
})

test('validateEntry messages', () => {
  expect(validateEntry(entry({ amount: 1000 }), trip)).toEqual([])
  expect(validateEntry(entry({ amount: 1000, participantIds: [] }), trip)).toContain('함께한 사람을 한 명 이상 선택하세요')
  expect(validateEntry(entry({ amount: 30000, items: [
    { id: '1', name: '맥주', amount: 16000, participantIds: ['a'] },
    { id: '2', name: '피자', amount: 15000, participantIds: ['a'] },
  ] }), trip)).toContain('품목 합계(31,000원)가 총액(30,000원)보다 큽니다')
  expect(validateEntry(entry({ amount: 30000, items: [{ id: '1', name: '맥주', amount: 1000, participantIds: [] }] }), trip))
    .toContain('품목 "맥주"에 함께한 사람을 선택하세요')
  expect(validateEntry(entry({ amount: 1000, payerId: 'zz' }), trip)).toContain('낸 사람을 선택하세요')
  expect(validateEntry(entry({ amount: 0 }), trip)).toEqual([])
  expect(validateEntry(entry({ amount: -1 }), trip)).toContain('금액을 올바르게 입력하세요')
})

test('memberUsage counts payer, participant or item participant', () => {
  const es = [
    entry({ payerId: 'a', participantIds: ['a'] }),
    entry({ payerId: 'b', participantIds: ['b'], items: [{ id: 'i', name: 'x', amount: 1, participantIds: ['c'] }] }),
    entry({ payerId: 'b', participantIds: ['b'] }),
  ]
  expect(memberUsage('c', es)).toBe(1)
  expect(memberUsage('b', es)).toBe(2)
  expect(memberUsage('a', es)).toBe(1)
})
