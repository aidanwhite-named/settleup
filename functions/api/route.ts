import { parseKakaoDirections, RouteError } from '../../shared/kakaoRoute'
import { forbidden, sameOrigin } from '../../shared/http'

interface Env {
  KAKAO_REST_KEY: string
}

const COORD = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}

export async function onRequestGet(ctx: { request: Request; env: Env }): Promise<Response> {
  if (!sameOrigin(ctx.request)) return forbidden()
  const q = new URL(ctx.request.url).searchParams
  const origin = q.get('origin') ?? ''
  const destination = q.get('destination') ?? ''
  const waypoints = (q.get('waypoints') ?? '').split('|').filter(Boolean)
  if (!COORD.test(origin) || !COORD.test(destination)) return json({ code: -1, message: '출발지와 도착지 좌표가 필요합니다' }, 400)
  if (waypoints.length > 5) return json({ code: -1, message: '경유지는 5개까지입니다' }, 400)
  if (!waypoints.every(w => COORD.test(w))) return json({ code: -1, message: '경유지 좌표가 잘못되었습니다' }, 400)

  const url = new URL('https://apis-navi.kakaomobility.com/v1/directions')
  url.searchParams.set('origin', origin)
  url.searchParams.set('destination', destination)
  if (waypoints.length) url.searchParams.set('waypoints', waypoints.join('|'))
  url.searchParams.set('priority', 'RECOMMEND')

  const res = await fetch(url.toString(), { headers: { Authorization: `KakaoAK ${ctx.env.KAKAO_REST_KEY}` } })
  if (!res.ok) return json({ code: res.status, message: '길찾기 서비스 오류' }, 502)
  try {
    return json(parseKakaoDirections(await res.json()))
  } catch (e) {
    if (e instanceof RouteError) return json({ code: e.code, message: e.message }, 422)
    throw e
  }
}
