import { compareEntries, hasCoords, type Entry, type Place, type Trip } from '../model/types'

export const DAY_COLORS = ['#6574BE', '#C4704F', '#4E8F76', '#A0658F', '#A3803A', '#4B8CA6', '#857464']

export interface MapMarker { entryId: string; order: number; lat: number; lng: number; day: number; color: string }
export interface MapLine { day: number; color: string; dashed: boolean; points: [number, number][]; entryId?: string }
export interface TimelineItem { entryId: string; order: number | null; day: number; at: string; title: string; amount: number; isMove: boolean }

export function dayNumber(trip: Trip, at: string): number {
  const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  return Math.round((utc(at) - utc(trip.startDate)) / 86400000) + 1
}

export const dayColor = (day: number) => DAY_COLORS[(Math.max(1, day) - 1) % DAY_COLORS.length]

export function entryTitle(e: Entry): string {
  if (!e.move) return e.place.name
  const { from, to, waypoints, roundTrip, drivers } = e.move
  // 돌아오는 길까지 계산했으면 출발지 이름으로 끝난다
  const route = [from, ...waypoints, to, ...(roundTrip ? [from] : [])].map(p => p.name || '?').join(' → ')
  return route + (drivers && drivers.length > 1 ? ` · ${drivers.length}대` : '')
}

/** 지도에 그릴 위치가 하나라도 있는지 */
export function hasMapData(entries: Entry[]): boolean {
  return entries.some(e => e.move
    ? (e.move.path?.length ?? 0) >= 2 || [e.move.from, ...e.move.waypoints, e.move.to].filter(hasCoords).length >= 2
    : hasCoords(e.place))
}

const pt = (p: Place): [number, number] => [p.lat!, p.lng!]

export function buildMapModel(trip: Trip, entries: Entry[]) {
  const sorted = [...entries].sort(compareEntries)
  const markers: MapMarker[] = []
  const lines: MapLine[] = []
  const timeline: TimelineItem[] = []
  let order = 0
  let prev: MapMarker | null = null
  let movedSince = false

  for (const e of sorted) {
    const day = dayNumber(trip, e.at)
    const color = dayColor(day)
    let itemOrder: number | null = null
    if (e.move) {
      const m = e.move
      if (m.path && m.path.length >= 2) {
        lines.push({ day, color, dashed: false, points: m.path, entryId: e.id })
        movedSince = true
      } else {
        const stops = [m.from, ...m.waypoints, m.to, ...(m.roundTrip ? [m.from] : [])].filter(hasCoords)
        if (stops.length >= 2) {
          lines.push({ day, color, dashed: true, points: stops.map(pt), entryId: e.id })
          movedSince = true
        }
      }
    } else if (hasCoords(e.place)) {
      itemOrder = ++order
      const mk: MapMarker = { entryId: e.id, order: itemOrder, lat: e.place.lat, lng: e.place.lng, day, color }
      if (prev && prev.day === day && !movedSince) {
        lines.push({ day, color, dashed: true, points: [[prev.lat, prev.lng], [mk.lat, mk.lng]] })
      }
      markers.push(mk)
      prev = mk
      movedSince = false
    }
    timeline.push({ entryId: e.id, order: itemOrder, day, at: e.at, title: entryTitle(e), amount: e.amount, isMove: !!e.move })
  }
  return { markers, lines, timeline }
}
