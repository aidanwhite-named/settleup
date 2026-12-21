import { hasCoords, type Entry, type Place } from '../model/types'

/** 검색 결과 중 하나를 고른다. 이미 위치가 있는 곳(anchor)이 있으면 가장 가까운 결과, 없으면 첫 결과. */
export function pickPlace(results: Place[], anchor?: Place): Place | undefined {
  const located = results.filter(hasCoords)
  if (!anchor || !hasCoords(anchor)) return located[0]
  const k = Math.cos((anchor.lat * Math.PI) / 180)
  const dist = (p: { lat: number; lng: number }) => (p.lat - anchor.lat) ** 2 + ((p.lng - anchor.lng) * k) ** 2
  return located.reduce<(typeof located)[number] | undefined>((best, p) => (!best || dist(p) < dist(best) ? p : best), undefined)
}

/** 위치를 찾을 때 기준이 되는 곳: 다른 기록 중 마지막으로 위치가 있는 곳 */
export function anchorFor(entries: Entry[], entryId: string): Place | undefined {
  return entries.filter(e => e.id !== entryId).map(e => e.move?.to ?? e.place).filter(hasCoords).pop()
}
