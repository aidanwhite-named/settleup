import { CATEGORY_LABEL, CATEGORIES, compareEntries, newDayTrip, shiftDay, trimMembers, tripMode } from '../../src/model/types'
import { entry } from '../settle/helpers'

test('day trips are simple, overnight trips detail, an explicit choice wins', () => {
  expect(tripMode({ startDate: '2027-01-10', endDate: '2027-01-10' })).toBe('simple')
  expect(tripMode({ startDate: '2027-01-10', endDate: '2027-01-11' })).toBe('detail')
  expect(tripMode({ startDate: '2027-01-10', endDate: '2027-01-11', mode: 'simple' })).toBe('simple')
})

test('entries at the same time keep the order they were typed', () => {
  const es = [entry({ id: 'b', createdAt: 2 }), entry({ id: 'a', createdAt: 1 }), entry({ id: 'old' })]
  expect(es.sort(compareEntries).map(e => e.id)).toEqual(['old', 'a', 'b'])
})

test('changing a day trip date moves that day only', () => {
  const es = [entry({ id: 'x', at: '2027-01-10T15:00' }), entry({ id: 'y', at: '2027-01-12T15:00' })]
  expect(shiftDay(es, '2027-01-10', '2027-01-09').map(e => [e.id, e.at])).toEqual([['x', '2027-01-09T15:00']])
  expect(shiftDay(es, '2027-01-10', '2027-01-10')).toEqual([])
})

test('ready-made day trip and category names', () => {
  expect(newDayTrip('2026-12-21')).toMatchObject({ name: '12/21 나들이', startDate: '2026-12-21', endDate: '2026-12-21', members: Array(6).fill({ name: '' }) })
  expect(CATEGORIES.map(c => CATEGORY_LABEL[c])).toEqual(['식사', '숙소', '비행기', '이동', '입장료', '기타'])
})

test('leftover blank slots are trimmed to six, names are never dropped', () => {
  const m = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }))
  expect(trimMembers(m('민수', '', '', '', '', '', '', '', '', '', '')).map(x => x.name)).toEqual(['민수', '', '', '', '', ''])
  expect(trimMembers(m('a', 'b', '', 'c', 'd', 'e', 'f', '')).map(x => x.name)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  expect(trimMembers(m('a', 'b', 'c', 'd', 'e', 'f', 'g'))).toHaveLength(7)
  expect(trimMembers(m('a', ''))).toHaveLength(2)
})
