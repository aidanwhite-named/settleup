import type { Entry, Trip } from './types'

export const won = (n: number) => n.toLocaleString('ko-KR') + '원'

/** 쉼표·공백·'원' 제거 후 양의 정수만 받는다 */
export function parseAmount(input: string): number | null {
  const s = input.replace(/[,\s원]/g, '')
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/** 금액 칸의 글자를 읽는다. 비었거나 0이면 0(금액 없음), 숫자가 아니면 null. */
export function readAmount(input: string): number | null {
  return /^[0\s원,]*$/.test(input) ? 0 : parseAmount(input)
}

export function validateEntry(e: Entry, trip: Trip): string[] {
  const errors: string[] = []
  const ids = new Set(trip.members.filter(m => m.name.trim()).map(m => m.id))
  if (!Number.isInteger(e.amount) || e.amount < 0) errors.push('금액을 올바르게 입력하세요')
  // 이름을 하나도 안 적었으면 사람 없이 저장해 둔다
  if (ids.size > 0 && ![e.payerId, ...(e.move?.drivers ?? [])].every(id => ids.has(id))) errors.push('낸 사람을 선택하세요')
  if (ids.size > 0 && e.participantIds.length === 0) errors.push('함께한 사람을 한 명 이상 선택하세요')
  let sum = 0
  for (const item of e.items) {
    sum += item.amount
    if (item.participantIds.length === 0) errors.push(`품목 "${item.name}"에 함께한 사람을 선택하세요`)
    if (!Number.isInteger(item.amount) || item.amount <= 0) errors.push(`품목 "${item.name}"의 금액을 올바르게 입력하세요`)
  }
  if (sum > e.amount) errors.push(`품목 합계(${won(sum)})가 총액(${won(e.amount)})보다 큽니다`)
  return errors
}

export function memberUsage(memberId: string, entries: Entry[]): number {
  return entries.filter(
    e => e.payerId === memberId || !!e.move?.drivers?.includes(memberId) || e.participantIds.includes(memberId) || e.items.some(i => i.participantIds.includes(memberId)),
  ).length
}
