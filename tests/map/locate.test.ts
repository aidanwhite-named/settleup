import { anchorFor, pickPlace } from '../../src/map/locate'
import { hasMapData } from '../../src/map/layout'
import { entry } from '../settle/helpers'

const seoul = { name: '카페 서울점', lat: 37.5, lng: 127 }
const jeju = { name: '카페 제주점', lat: 33.5, lng: 126.5 }

test('without an anchor the first result wins, with one the nearest wins', () => {
  expect(pickPlace([seoul, jeju])).toBe(seoul)
  expect(pickPlace([seoul, jeju], { name: '제주공항', lat: 33.51, lng: 126.49 })).toBe(jeju)
  expect(pickPlace([], jeju)).toBeUndefined()
})

test('anchor is the last located entry other than itself', () => {
  const es = [entry({ id: '1', place: seoul }), entry({ id: '2', place: jeju }), entry({ id: '3' })]
  expect(anchorFor(es, '3')).toBe(jeju)
  expect(anchorFor(es, '2')).toBe(seoul)
})

test('map has data only when something is located', () => {
  expect(hasMapData([entry({})])).toBe(false)
  expect(hasMapData([entry({ place: jeju })])).toBe(true)
  const move = { from: seoul, to: jeju, waypoints: [], include: { toll: true, fuel: true, taxi: false } }
  expect(hasMapData([entry({ move })])).toBe(true)
  expect(hasMapData([entry({ move: { ...move, from: { name: '집' } } })])).toBe(false)
})
