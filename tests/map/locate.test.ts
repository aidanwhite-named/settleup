import { anchorFor, pickPlace } from '../../src/map/locate'
import { hasMapData } from '../../src/map/layout'
import { entry } from '../settle/helpers'

const seoul = { name: '카페 서울점', lat: 37.5, lng: 127 }
const jeju = { name: '카페 제주점', lat: 33.5, lng: 126.5 }

const at = (name: string, lat: number, lng: number) => ({ name, lat, lng })

// 아래 결과는 카카오 검색에서 실제로 나온 이름과 위치다
test('a word that is not a place gets no location', () => {
  const lunch = [at('가보정 1관', 37.27, 127.03), at('또순이네 양평동점', 37.54, 126.9), at('고옥', 35.14, 129.11), at('진중 우육면관 본점', 37.57, 126.99)]
  expect(pickPlace(lunch, '점심')).toBeUndefined()
  expect(pickPlace(lunch, '점심', at('경복궁', 37.58, 126.98))).toBeUndefined()
  // 결과가 한 지역에 몰려 있어도 이름이 다르면 찍지 않는다
  expect(pickPlace([at('롯데렌터카 제주오토하우스지점', 33.51, 126.5), at('제주공항렌트카 본사', 33.5, 126.49)], '렌트카')).toBeUndefined()
  expect(pickPlace([], '점심')).toBeUndefined()
})

test('a name found in one area is located, preferring the exact name', () => {
  const palace = [at('경복궁 주차장', 37.58, 126.98), at('경복궁', 37.579, 126.977), at('경복궁 관훈점', 37.57, 126.98)]
  expect(pickPlace(palace, '경복궁')?.lat).toBe(37.579)
  expect(pickPlace([at('성산일출봉', 33.46, 126.94)], '성산 일출봉')?.lat).toBe(33.46)
  expect(pickPlace([at('제주국제공항', 33.51, 126.49), at('제주공항렌트카 본사', 33.5, 126.49)], '제주공항')?.name).toBe('제주국제공항')
})

test('a shop with many branches is located only near a known place', () => {
  const shops = [seoul, at('카페 경주점', 35.83, 129.21), jeju]
  expect(pickPlace(shops, '카페')).toBeUndefined()
  expect(pickPlace(shops, '카페', at('제주공항', 33.51, 126.49))).toBe(jeju)
  expect(pickPlace(shops, '카페', at('대전', 36.35, 127.38))).toBeUndefined()
  expect(pickPlace([at('장보기', 37.3, 127.63), at('장보기', 37.52, 127.16)], '장보기')).toBeUndefined()
})

test('a region name keeps the region even when other results are elsewhere', () => {
  expect(pickPlace([at('제주', 33.489, 126.498), at('롯데호텔 제주', 33.25, 126.41), at('제주집', 37.5, 127)], '제주')?.lat).toBe(33.489)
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
