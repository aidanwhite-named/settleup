import { regionPlace } from '../../src/map/kakao'

const region = (address_name: string) => ({ address_name, address_type: 'REGION', y: '36.351', x: '127.385' })

test('a city, county or district name becomes a place', () => {
  expect(regionPlace('대전', [region('대전')])).toEqual({ name: '대전', address: '대전', lat: 36.351, lng: 127.385 })
  expect(regionPlace('증평', [region('충북 증평군')])?.address).toBe('충북 증평군')
})

test('ambiguous regions, small neighbourhoods and street addresses do not', () => {
  expect(regionPlace('중구', [region('서울 중구'), region('부산 중구')])).toBeUndefined()
  expect(regionPlace('우동', [region('부산 해운대구 우동')])).toBeUndefined()
  expect(regionPlace('x', [{ ...region('서울 중구'), address_type: 'ROAD_ADDR' }])).toBeUndefined()
  expect(regionPlace('점심', [])).toBeUndefined()
})
