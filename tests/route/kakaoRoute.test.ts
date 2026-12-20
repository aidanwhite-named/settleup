import { parseKakaoDirections, RouteError } from '../../shared/kakaoRoute'
import { okResponse, failResponse } from './fixture'

test('parses summary and flips vertexes into [lat,lng]', () => {
  expect(parseKakaoDirections(okResponse)).toEqual({
    distanceM: 32000, durationS: 2400, tollFare: 3000, taxiFare: 41000,
    path: [[37.5, 126.9], [37.6, 127.0]],
  })
})

test('non-zero result_code throws RouteError', () => {
  try {
    parseKakaoDirections(failResponse)
    throw new Error('no throw')
  } catch (e) {
    expect(e).toBeInstanceOf(RouteError)
    expect((e as RouteError).code).toBe(104)
    expect((e as RouteError).message).toBe('출발지와 도착지가 너무 가까움')
  }
})
