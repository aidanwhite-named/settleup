export interface RouteResult {
  distanceM: number
  durationS: number
  tollFare: number
  taxiFare: number
  path: [number, number][] // [lat, lng]
}

export class RouteError extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.name = 'RouteError'
    this.code = code
  }
}

export function parseKakaoDirections(json: unknown): RouteResult {
  const route = (json as any)?.routes?.[0]
  if (!route) throw new RouteError(-2, '경로 응답이 비어 있습니다')
  if (route.result_code !== 0) throw new RouteError(route.result_code, route.result_msg ?? '경로를 찾지 못했습니다')
  const path: [number, number][] = []
  for (const section of route.sections ?? []) {
    for (const road of section.roads ?? []) {
      const v: number[] = road.vertexes ?? []
      for (let i = 0; i + 1 < v.length; i += 2) path.push([v[i + 1], v[i]])
    }
  }
  return {
    distanceM: route.summary.distance,
    durationS: route.summary.duration,
    tollFare: route.summary.fare?.toll ?? 0,
    taxiFare: route.summary.fare?.taxi ?? 0,
    path,
  }
}
