export type Category = 'meal' | 'lodging' | 'flight' | 'transport' | 'ticket' | 'etc'

export const CATEGORIES: Category[] = ['meal', 'lodging', 'flight', 'transport', 'ticket', 'etc']

export const CATEGORY_LABEL: Record<Category, string> = {
  meal: '식사',
  lodging: '숙소',
  flight: '비행기',
  transport: '이동',
  ticket: '입장료',
  etc: '기타',
}

export const CATEGORY_ICON: Record<Category, string> = {
  meal: '🍽️',
  lodging: '🏨',
  flight: '✈️',
  transport: '🚗',
  ticket: '🎫',
  etc: '🧾',
}

export interface Member {
  id: string
  name: string
}

/** simple = 당일치기(장소·금액만), detail = 숙박(일시·분류까지) */
export type TripMode = 'simple' | 'detail'

export interface Trip {
  id: string
  name: string
  startDate: string // 'YYYY-MM-DD'
  endDate: string
  members: Member[]
  fuelPricePerL: number
  kmPerL: number
  createdAt: string
  mode?: TripMode // 직접 고르지 않았으면 기간으로 정한다
  lastBackupAt?: string
  share?: { id: string; token: string }
}

export interface Place {
  name: string
  address?: string
  lat?: number
  lng?: number
}

export interface Item {
  id: string
  name: string
  amount: number
  participantIds: string[]
}

export interface MoveInfo {
  from: Place
  to: Place
  waypoints: Place[]
  distanceM?: number
  durationS?: number
  tollFare?: number
  taxiFare?: number
  fuelCost?: number
  include: { toll: boolean; fuel: boolean; taxi: boolean }
  path?: [number, number][] // [lat, lng]
}

export interface Entry {
  id: string
  tripId: string
  at: string // 'YYYY-MM-DDTHH:mm'
  place: Place
  category: Category
  amount: number
  payerId: string
  participantIds: string[]
  personal: boolean
  memo: string
  photoIds: string[]
  items: Item[]
  move?: MoveInfo
  createdAt?: number // 일시가 같을 때 입력한 순서
}

export const DEFAULT_FUEL_PRICE_PER_L = 1700
export const DEFAULT_KM_PER_L = 12

export function newId(): string {
  return crypto.randomUUID()
}

export function newTrip(name: string, startDate: string, endDate: string, memberNames: string[]): Trip {
  return {
    id: newId(),
    name,
    startDate,
    endDate,
    members: memberNames.map(n => ({ id: newId(), name: n })),
    fuelPricePerL: DEFAULT_FUEL_PRICE_PER_L,
    kmPerL: DEFAULT_KM_PER_L,
    createdAt: new Date().toISOString(),
  }
}

export function tripMode(trip: Pick<Trip, 'mode' | 'startDate' | 'endDate'>): TripMode {
  return trip.mode ?? (trip.startDate === trip.endDate ? 'simple' : 'detail')
}

/** 일시 순, 같으면 입력한 순서 */
export function compareEntries(a: Entry, b: Entry): number {
  return a.at.localeCompare(b.at) || (a.createdAt ?? 0) - (b.createdAt ?? 0)
}

/** 당일 여행의 날짜를 바꿀 때 그날 지출도 새 날짜로 옮긴다. 바뀐 지출만 돌려준다. */
export function shiftDay(entries: Entry[], from: string, to: string): Entry[] {
  if (from === to) return []
  return entries.filter(e => e.at.startsWith(from)).map(e => ({ ...e, at: to + e.at.slice(10) }))
}

/** 기기 시각 기준 오늘 'YYYY-MM-DD' */
export function localToday(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** 바로 쓸 수 있는 오늘 당일치기 여행 */
export function newDayTrip(today = localToday()): Trip {
  return newTrip(`${+today.slice(5, 7)}/${+today.slice(8, 10)} 나들이`, today, today, ['나'])
}

export function hasCoords(p: Place): p is Place & { lat: number; lng: number } {
  return typeof p.lat === 'number' && typeof p.lng === 'number'
}
