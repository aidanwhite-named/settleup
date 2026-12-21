import { applyCell, toggleMember, newDraft, draftReady, dropMember } from '../../src/sheet/edit'
import { trip } from '../ui/fixtures'
import { entry } from '../settle/helpers'

const base = entry({ amount: 10000, place: { name: '카페', lat: 33.5, lng: 126.5 } })

test('amount with commas is saved', () => {
  const r = applyCell(base, 'amount', '12,000', trip)
  expect(r.errors).toEqual([])
  expect(r.entry.amount).toBe(12000)
})

test('blank amount is allowed, text is an error', () => {
  expect(applyCell(base, 'amount', '', trip)).toMatchObject({ errors: [], entry: { amount: 0 } })
  expect(applyCell(base, 'amount', 'abc', trip).errors).toContain('금액은 숫자로 입력하세요')
})

test('renaming the place drops coordinates, same name keeps them', () => {
  expect(applyCell(base, 'place', '다른 카페', trip).entry.place).toEqual({ name: '다른 카페' })
  expect(applyCell(base, 'place', ' 카페 ', trip).entry.place).toEqual(base.place)
})

test('empty place is an error', () => {
  expect(applyCell(base, 'place', '  ', trip).errors).toContain('장소를 입력하세요')
})

test('category, memo and time', () => {
  expect(applyCell(base, 'category', 'ticket', trip).entry.category).toBe('ticket')
  expect(applyCell(base, 'category', 'xx', trip).errors).toContain('분류를 선택하세요')
  expect(applyCell(base, 'memo', '맛집', trip).entry.memo).toBe('맛집')
  expect(applyCell(base, 'at', '2027-01-11T09:30', trip).entry.at).toBe('2027-01-11T09:30')
  expect(applyCell(base, 'at', '내일', trip).errors).toContain('일시를 올바르게 입력하세요')
})

test('personal on keeps only the payer, off brings everyone back', () => {
  const on = applyCell({ ...base, items: [{ id: 'i', name: 'x', amount: 1000, participantIds: ['a'] }] }, 'personal', 'true', trip).entry
  expect(on.personal).toBe(true)
  expect(on.participantIds).toEqual(['a'])
  expect(on.items).toEqual([])
  const off = applyCell(on, 'personal', 'false', trip).entry
  expect(off.personal).toBe(false)
  expect(off.participantIds).toEqual(['a', 'b', 'c'])
})

test('toggleMember removes and re-adds in member order', () => {
  const out = toggleMember(base, 'b', trip)
  expect(out.entry.participantIds).toEqual(['a', 'c'])
  expect(toggleMember(out.entry, 'b', trip).entry.participantIds).toEqual(['a', 'b', 'c'])
})

test('toggleMember refuses to remove the last person', () => {
  const r = toggleMember({ ...base, participantIds: ['a'] }, 'a', trip)
  expect(r.errors).toContain('함께한 사람을 한 명 이상 선택하세요')
})

test('toggleMember on itemized or personal entries changes nothing', () => {
  const itemized = { ...base, items: [{ id: 'i', name: 'x', amount: 1000, participantIds: ['a'] }] }
  const r = toggleMember(itemized, 'b', trip)
  expect(r.needsDetail).toBe(true)
  expect(r.entry).toBe(itemized)
  const p = { ...base, personal: true, participantIds: ['a'] }
  expect(toggleMember(p, 'b', trip).entry).toBe(p)
})

test('newDraft follows the previous row, draftReady needs a place or an amount', () => {
  const prev = entry({ at: '2027-01-11T15:00', payerId: 'b' })
  const d = newDraft(trip, prev)
  expect(d.at).toBe('2027-01-11T15:00')
  expect(d.payerId).toBe('a')
  expect(d.participantIds).toEqual(['a', 'b', 'c'])
  expect(d.category).toBe('meal')
  expect(d.id).not.toBe(prev.id)
  expect(draftReady(d, trip)).toBe(false)
  expect(draftReady({ ...d, amount: 5000 }, trip)).toBe(true)
  expect(draftReady({ ...d, place: { name: '카페' } }, trip)).toBe(true)
  expect(newDraft(trip).at).toBe('2027-01-10T12:00')
  expect(newDraft(trip).payerId).toBe('a')
})

test('a person who paid for one of the cars cannot be dropped', () => {
  const move = { from: { name: 'x' }, to: { name: 'y' }, waypoints: [], include: { toll: true, fuel: true }, drivers: ['a', 'b'] }
  expect(dropMember({ ...base, move }, 'b')).toBeNull()
  expect(dropMember({ ...base, move }, 'c')?.participantIds).toEqual(['a', 'b'])
})
