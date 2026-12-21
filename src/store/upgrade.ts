import { padMembers, type Entry, type Trip } from '../model/types'
import { memberUsage } from '../model/validate'
import { listEntries, saveEntry, saveTrip } from './db'

/**
 * 이름 빈칸이 생기기 전에 만든 여행을 한 번만 바꾼다: 자동으로 들어가던 '나'를 없애고 이름 칸을 채운다.
 * - 일행이 '나'뿐이면 빈칸으로 돌리고, 지출은 이름을 적는 사람들이 나누도록 비워 둔다.
 * - 다른 사람과 나눈 지출이 있으면 계산이 달라지지 않게 '1번'으로만 바꾼다.
 */
export function upgradeTrip(trip: Trip, entries: Entry[]): { trip: Trip; entries: Entry[] } {
  const me = trip.members.find(m => m.name.trim() === '나')
  const named = trip.members.filter(m => m.name.trim())
  const alone = !!me && named.length === 1 && entries.every(e => e.items.length === 0)
  const blank = !!me && (alone || memberUsage(me.id, entries) === 0)
  const members = trip.members.map(m => (m === me ? { ...m, name: blank ? '' : `${trip.members.indexOf(m) + 1}번` } : m))
  return {
    trip: { ...trip, members: padMembers(members), blankSlots: true },
    entries: alone ? entries.map(e => ({ ...e, payerId: '', participantIds: [] })) : [],
  }
}

export async function upgradeStored(trip: Trip): Promise<Trip> {
  if (trip.blankSlots) return trip
  const next = upgradeTrip(trip, await listEntries(trip.id))
  for (const e of next.entries) await saveEntry(e)
  await saveTrip(next.trip)
  return next.trip
}
