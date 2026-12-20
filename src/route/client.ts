import { hasCoords, type Place } from '../model/types'
import { RouteError, type RouteResult } from '../../shared/kakaoRoute'

const xy = (p: Place) => `${p.lng},${p.lat}`

export async function fetchRoute(from: Place, to: Place, waypoints: Place[]): Promise<RouteResult> {
  if (![from, to, ...waypoints].every(hasCoords)) throw new RouteError(-1, '좌표가 있는 장소를 선택하세요')
  const q = new URLSearchParams({ origin: xy(from), destination: xy(to) })
  if (waypoints.length) q.set('waypoints', waypoints.map(xy).join('|'))
  const res = await fetch('/api/route?' + q.toString())
  const body: any = await res.json().catch(() => ({}))
  if (!res.ok) throw new RouteError(body.code ?? res.status, body.message ?? '경로를 계산하지 못했습니다')
  return body as RouteResult
}
