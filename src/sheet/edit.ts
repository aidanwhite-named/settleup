import { CATEGORIES, newId, type Category, type Entry, type Trip } from '../model/types'
import { readAmount, validateEntry } from '../model/validate'

export type SheetCol = 'at' | 'place' | 'category' | 'amount' | 'personal' | 'memo'

const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const allIds = (trip: Trip) => trip.members.map(m => m.id)

/** 표의 칸 하나를 바꾼 결과. errors가 있으면 저장하지 않는다. */
export function applyCell(e: Entry, col: SheetCol, raw: string, trip: Trip): { entry: Entry; errors: string[] } {
  const own: string[] = []
  let next: Entry = e
  switch (col) {
    case 'at':
      if (AT.test(raw)) next = { ...e, at: raw }
      else own.push('일시를 올바르게 입력하세요')
      break
    case 'place': {
      const name = raw.trim()
      if (!name) own.push('장소를 입력하세요')
      else if (name !== e.place.name) next = { ...e, place: { name } } // 이름이 바뀌면 좌표는 버린다
      break
    }
    case 'category':
      if ((CATEGORIES as string[]).includes(raw)) next = { ...e, category: raw as Category }
      else own.push('분류를 선택하세요')
      break
    case 'amount': {
      const amount = readAmount(raw)
      if (amount === null) own.push('금액은 숫자로 입력하세요')
      else next = { ...e, amount }
      break
    }
    case 'personal':
      next = raw === 'true'
        ? { ...e, personal: true, participantIds: [e.payerId].filter(Boolean), items: [] }
        : { ...e, personal: false, participantIds: allIds(trip) }
      break
    case 'memo':
      next = { ...e, memo: raw }
      break
  }
  return { entry: next, errors: [...own, ...validateEntry(next, trip)] }
}

/** 일행 칸 클릭: 참여/빠짐 전환. 품목 나누기가 있으면 상세 창이 필요하다. */
export function toggleMember(e: Entry, memberId: string, trip: Trip): { entry: Entry; errors: string[]; needsDetail: boolean } {
  if (e.personal) return { entry: e, errors: [], needsDetail: false }
  if (e.items.length > 0) return { entry: e, errors: [], needsDetail: true }
  const has = e.participantIds.includes(memberId)
  const ids = allIds(trip).filter(id => (id === memberId ? !has : e.participantIds.includes(id)))
  const next = { ...e, participantIds: ids }
  const errors = validateEntry(next, trip)
  return { entry: errors.length ? e : next, errors, needsDetail: false }
}

/** 지출에서 한 사람을 뺀다. 그 사람이 냈거나 혼자 쓴 지출이면 뺄 수 없어 null. */
export function dropMember(e: Entry, memberId: string): Entry | null {
  if (e.payerId === memberId || e.move?.drivers?.includes(memberId)) return null
  const without = (ids: string[]) => ids.filter(id => id !== memberId)
  const next = {
    ...e,
    participantIds: without(e.participantIds),
    items: e.items.map(i => ({ ...i, participantIds: without(i.participantIds) })),
  }
  const emptied = (before: string[], after: string[]) => before.length > 0 && after.length === 0
  if (emptied(e.participantIds, next.participantIds) || e.items.some((i, n) => emptied(i.participantIds, next.items[n].participantIds))) return null
  return next
}

export function newDraft(trip: Trip, prev?: Entry, category: Category = 'meal'): Entry {
  return {
    id: newId(),
    tripId: trip.id,
    at: prev?.at ?? `${trip.startDate}T12:00`,
    place: { name: '' },
    category,
    amount: 0,
    payerId: trip.members[0]?.id ?? '',
    participantIds: allIds(trip),
    personal: false,
    memo: '',
    photoIds: [],
    items: [],
  }
}

/** 새 줄을 지출로 저장해도 되는지: 장소나 금액 중 하나는 있어야 한다. */
export function draftReady(e: Entry, trip: Trip): boolean {
  return (!!e.place.name.trim() || e.amount > 0) && validateEntry(e, trip).length === 0
}
