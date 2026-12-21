import type { Entry } from '../model/types'

/** 금액을 균등 분배. 나누어 떨어지지 않는 원은 목록 앞쪽부터 1원씩. */
export function splitEven(amount: number, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  if (ids.length === 0) return out
  const base = Math.floor(amount / ids.length)
  let rest = amount - base * ids.length
  for (const id of ids) {
    out[id] = (out[id] ?? 0) + base + (rest > 0 ? 1 : 0)
    if (rest > 0) rest--
  }
  return out
}

/** 지출 1건을 누가 얼마 냈는지. 차가 여러 대인 이동은 차마다 같은 금액을 낸 것으로 본다. */
export function entryPayments(e: Entry): Record<string, number> {
  const drivers = e.move?.drivers
  return drivers && drivers.length > 1 ? splitEven(e.amount, drivers) : { [e.payerId]: e.amount }
}

function addInto(target: Record<string, number>, add: Record<string, number>) {
  for (const [k, v] of Object.entries(add)) target[k] = (target[k] ?? 0) + v
}

/** 지출 1건의 사람별 몫. 개인 비용이면 빈 객체. */
export function entryShares(e: Entry): Record<string, number> {
  if (e.personal) return {}
  const out: Record<string, number> = {}
  let itemsTotal = 0
  for (const item of e.items) {
    itemsTotal += item.amount
    addInto(out, splitEven(item.amount, item.participantIds))
  }
  addInto(out, splitEven(e.amount - itemsTotal, e.participantIds))
  return out
}
