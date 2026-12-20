export type Category = 'meal' | 'ticket' | 'transport' | 'etc'

export const CATEGORIES: Category[] = ['meal', 'ticket', 'transport', 'etc']

export const CATEGORY_LABEL: Record<Category, string> = {
  meal: '식사',
  ticket: '입장료',
  transport: '이동',
  etc: '기타',
}

export const CATEGORY_ICON: Record<Category, string> = {
  meal: '🍽️',
  ticket: '🎫',
  transport: '🚗',
  etc: '🧾',
}

export interface Member {
  id: string
  name: string
}

export interface Trip {
  id: string
  name: string
  startDate: string // 'YYYY-MM-DD'
  endDate: string
  members: Member[]
  fuelPricePerL: number
  kmPerL: number
  createdAt: string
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

export function hasCoords(p: Place): p is Place & { lat: number; lng: number } {
  return typeof p.lat === 'number' && typeof p.lng === 'number'
}
