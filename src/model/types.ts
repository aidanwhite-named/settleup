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

export type PhotoKind = 'receipt' | 'trip'
export interface TripPhoto { id: string; kind: PhotoKind; guest?: string } // guest: 이 공유 링크로 받은 사진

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
  blankSlots?: boolean // 이름 빈칸을 쓰는 여행(없으면 예전 여행이라 열 때 바꾼다)
  photos?: TripPhoto[] // 지출에 붙이지 않고 여행에 올린 영수증과 사진
  removedGuests?: string[] // 공유 링크로 받았다가 지운 사진(다시 들어오지 않게)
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
  roundTrip?: boolean // 출발지로 돌아오는 길까지 계산(없으면 마지막 목적지까지)
  distanceM?: number
  durationS?: number
  tollFare?: number
  taxiFare?: number
  fuelCost?: number
  include: { toll: boolean; fuel: boolean; taxi?: boolean } // taxi는 예전 기록에만 있다
  drivers?: string[] // 차가 두 대 이상일 때 차마다 돈을 낸 사람. 거리·유류비·통행료는 한 대 기준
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

export const DEFAULT_SLOTS = 6

export const blankMember = (): Member => ({ id: newId(), name: '' })

/** 이름 칸이 기본 개수가 되도록 빈칸을 채운다 */
export function padMembers(members: Member[]): Member[] {
  return [...members, ...Array.from({ length: Math.max(0, DEFAULT_SLOTS - members.length) }, blankMember)]
}

/** 이동비로 묶어 보여 줄 기록: 이동 경로와 분류가 '이동'인 지출(택시·주차 등) */
export const isTransport = (e: Entry) => !!e.move || e.category === 'transport'

/** 쓰지 않고 남은 빈칸을 뒤에서부터 덜어 기본 개수로 맞춘다. 이름을 적은 칸은 그대로 둔다. */
export function trimMembers(members: Member[]): Member[] {
  const out = [...members]
  for (let i = out.length - 1; i >= 0 && out.length > DEFAULT_SLOTS; i--) if (!out[i].name.trim()) out.splice(i, 1)
  return out
}

/** 이름을 적은 사람만 남긴 여행. 빈칸은 계산과 선택에 쓰지 않는다. */
export function namedTrip(trip: Trip): Trip {
  return { ...trip, members: trip.members.filter(m => m.name.trim()) }
}

/** 이름을 적기 전에 넣은 지출은 사람이 비어 있다. 이름이 생기면 첫 사람이 내고 모두 함께한 것으로 본다. */
export function resolveEntry(e: Entry, named: Trip): Entry {
  const payerId = e.payerId || (named.members[0]?.id ?? '')
  const participantIds = e.participantIds.length ? e.participantIds : e.personal ? [payerId].filter(Boolean) : named.members.map(m => m.id)
  const drivers = e.move?.drivers
  return { ...e, payerId, participantIds, ...(drivers ? { move: { ...e.move!, drivers: drivers.map(id => id || payerId) } } : {}) }
}

/** resolveEntry가 채운 값을 바꾸지 않았으면 저장할 때 다시 비워, 나중에 적은 이름도 함께 들어가게 한다. */
export function unresolveEntry(next: Entry, stored: Entry, named: Trip): Entry {
  const shown = resolveEntry(stored, named)
  const samePeople = next.personal === stored.personal && next.participantIds.join() === shown.participantIds.join()
  return {
    ...next,
    payerId: next.payerId === shown.payerId ? stored.payerId : next.payerId,
    participantIds: samePeople ? stored.participantIds : next.participantIds,
    ...(next.move && next.move.drivers?.join() === shown.move?.drivers?.join() && stored.move?.drivers
      ? { move: { ...next.move, drivers: stored.move.drivers } }
      : {}),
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
  const t = newTrip(`${+today.slice(5, 7)}/${+today.slice(8, 10)} 나들이`, today, today, [])
  return { ...t, members: padMembers([]), blankSlots: true }
}

export function hasCoords(p: Place): p is Place & { lat: number; lng: number } {
  return typeof p.lat === 'number' && typeof p.lng === 'number'
}
