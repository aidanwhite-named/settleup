import { buildMapModel, entryTitle } from '../../src/map/layout'
import { trip } from '../ui/fixtures'
import { entry } from '../settle/helpers'

const A = { name: 'A', lat: 33.5, lng: 126.5 }
const B = { name: 'B', lat: 33.4, lng: 126.6 }
const C = { name: 'C', lat: 33.3, lng: 126.7 }

test('entry without coordinates is only in the timeline', () => {
  const m = buildMapModel(trip, [entry({ id: 'x', place: { name: '어딘가' } })])
  expect(m.markers).toEqual([])
  expect(m.timeline).toMatchObject([{ entryId: 'x', order: null, day: 1, title: '어딘가' }])
})

test('markers are numbered by time and joined with dashed lines within a day', () => {
  const m = buildMapModel(trip, [
    entry({ id: 'c', at: '2027-01-11T10:00', place: C }),
    entry({ id: 'a', at: '2027-01-10T09:00', place: A }),
    entry({ id: 'b', at: '2027-01-10T13:00', place: B }),
  ])
  expect(m.markers.map(x => [x.entryId, x.order, x.day])).toEqual([['a', 1, 1], ['b', 2, 1], ['c', 3, 2]])
  expect(m.lines).toHaveLength(1)
  expect(m.lines[0]).toMatchObject({ day: 1, dashed: true, points: [[33.5, 126.5], [33.4, 126.6]] })
  expect(m.markers[0].color).not.toBe(m.markers[2].color)
})

test('a move with a path draws a solid line instead of a dashed one', () => {
  const m = buildMapModel(trip, [
    entry({ id: 'a', at: '2027-01-10T09:00', place: A }),
    entry({ id: 'mv', at: '2027-01-10T11:00', category: 'transport', place: B,
      move: { from: A, to: B, waypoints: [], include: { toll: true, fuel: true, taxi: false }, path: [[33.5, 126.5], [33.45, 126.55], [33.4, 126.6]] } }),
    entry({ id: 'b', at: '2027-01-10T13:00', place: B }),
  ])
  expect(m.lines).toHaveLength(1)
  expect(m.lines[0]).toMatchObject({ dashed: false, day: 1 })
  expect(m.lines[0].points).toHaveLength(3)
  expect(m.timeline.find(t => t.entryId === 'mv')).toMatchObject({ order: null, isMove: true, title: 'A → B' })
})

test('move titles list every destination, the way back and the cars', () => {
  const move = { from: A, to: C, waypoints: [B], include: { toll: true, fuel: true } }
  const title = (m: object) => entryTitle(entry({ move: { ...move, ...m } }))
  expect(title({})).toBe('A → B → C')
  expect(title({ roundTrip: true, drivers: ['a', 'b'] })).toBe('A → B → C → A · 2대')
  expect(title({ roundTrip: true, waypoints: [] })).toBe('A → C → A')
})
