import { hasCoords, type Entry, type Place } from '../model/types'

type Located = Place & { lat: number; lng: number }
const NEAR_KM = 30

function km(a: Located, b: Located): number {
  const k = Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * k) * 111
}

const squash = (s: string) => s.replace(/\s/g, '').toLowerCase()

/**
 * 적은 이름이 가리키는 곳이 분명할 때만 고른다. '점심'이나 '편의점'처럼 아무 가게나 나오는 말은 undefined.
 * 지점이 여러 곳인 가게는 이미 위치가 있는 곳(anchor) 근처에 있을 때만 고른다.
 */
export function pickPlace(results: Place[], name: string, anchor?: Place): Place | undefined {
  const located = results.filter(hasCoords)
  const typed = squash(name)
  const exact = located.filter(p => squash(p.name) === typed)
  if (exact.length === 1) return exact[0]
  // 결과가 거의 다 한 지역에 모여 있으면 그곳이다
  const first = exact[0] ?? located[0]
  if (!first) return undefined
  const together = located.filter(p => km(first, p) <= NEAR_KM).length >= located.length * 0.8
  if (together && located.some(p => squash(p.name).startsWith(typed))) return first
  if (!anchor || !hasCoords(anchor)) return undefined
  const branch = (p: Place) => p.name.startsWith(name.trim() + ' ') && p.name.endsWith('점')
  return located
    .filter(p => (exact.includes(p) || branch(p)) && km(anchor, p) <= NEAR_KM)
    .sort((a, b) => km(anchor, a) - km(anchor, b))[0]
}

/** 위치를 찾을 때 기준이 되는 곳: 다른 기록 중 마지막으로 위치가 있는 곳 */
export function anchorFor(entries: Entry[], entryId: string): Place | undefined {
  return entries.filter(e => e.id !== entryId).map(e => e.move?.to ?? e.place).filter(hasCoords).pop()
}
