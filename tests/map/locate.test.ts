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

test('a kind of shop or a chain is never guessed, even near a known place', () => {
  const games = [at('보드게임카페 레드버튼 서면점', 35.154, 129.062), at('보드게임카페 레드버튼 안산점', 37.318, 126.838), at('히어로보드게임카페 홍대1호점', 37.552, 126.922), at('보드게임카페 레드버튼 부평점', 37.492, 126.724)]
  expect(pickPlace(games, '보드게임카페')).toBeUndefined()
  expect(pickPlace(games, '보드게임카페', at('홍대입구역', 37.557, 126.924))).toBeUndefined()
  expect(pickPlace([seoul, at('카페 경주점', 35.83, 129.21), jeju], '카페', at('제주공항', 33.51, 126.49))).toBeUndefined()
})

test('방탈출카페 is not located, whatever the known place is', () => {
  const rooms = [
    at('마스터키 건대점', 37.541, 127.064), at('마스터키 은행직영점', 36.327, 127.428), at('마스터키 홍대상수점', 37.548, 126.921),
    at('마스터키 전주고사점', 35.82, 127.146), at('마스터키 화정점', 37.632, 126.831), at('마스터키 궁동직영점', 36.362, 127.35),
    at('마스터키 동성로2호점', 35.868, 128.597), at('마스터키 노바홍대점', 37.551, 126.923), at('코드케이 강남점', 37.503, 127.026), at('마스터키 익산점', 35.961, 126.958),
  ]
  expect(pickPlace(rooms, '방탈출카페')).toBeUndefined()
  for (const near of rooms) expect(pickPlace(rooms, '방탈출카페', near)).toBeUndefined()
})

test('of several places with exactly the typed name, only one near a known place is used', () => {
  const same = [at('장보기', 37.3, 127.63), at('장보기', 35.1, 129.0)]
  expect(pickPlace(same, '장보기')).toBeUndefined()
  expect(pickPlace(same, '장보기', at('부산역', 35.115, 129.04))).toBe(same[1])
  expect(pickPlace(same, '장보기', at('대전', 36.35, 127.38))).toBeUndefined()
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
