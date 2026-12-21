import { CATEGORIES, type Category, type Entry, type Member } from '../model/types'
import { entryShares } from './split'

export interface MatrixRow {
  memberId: string
  byCategory: Record<Category, number>
  share: number
  paid: number
  balance: number
  personal: number
}

const emptyRow = (memberId: string): MatrixRow => ({
  memberId,
  byCategory: Object.fromEntries(CATEGORIES.map(c => [c, 0])) as Record<Category, number>,
  share: 0,
  paid: 0,
  balance: 0,
  personal: 0,
})

/** 사람 × 분류 정산표. 각 행의 분류 합 = 쓴 몫, 합계 행은 모든 사람의 합. */
export function settlementMatrix(members: Member[], entries: Entry[]) {
  const map = new Map<string, MatrixRow>(members.map(m => [m.id, emptyRow(m.id)]))
  const row = (id: string) => {
    if (!map.has(id)) map.set(id, emptyRow(id))
    return map.get(id)!
  }
  for (const e of entries) {
    if (e.personal) {
      row(e.payerId).personal += e.amount
      continue
    }
    row(e.payerId).paid += e.amount
    for (const [id, v] of Object.entries(entryShares(e))) {
      const r = row(id)
      r.byCategory[e.category] += v
      r.share += v
    }
  }
  const rows = [...map.values()].map(r => ({ ...r, balance: r.paid - r.share }))
  const total = emptyRow('')
  for (const r of rows) {
    for (const c of CATEGORIES) total.byCategory[c] += r.byCategory[c]
    total.share += r.share
    total.paid += r.paid
    total.balance += r.balance
    total.personal += r.personal
  }
  return { rows, total, hasPersonal: total.personal > 0 }
}
