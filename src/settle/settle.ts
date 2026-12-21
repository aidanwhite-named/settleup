import { CATEGORIES, type Category, type Entry, type Member } from '../model/types'
import { entryPayments, entryShares } from './split'

export interface PersonSummary {
  memberId: string
  share: number
  paid: number
  balance: number // paid - share; 양수면 받을 돈
  personal: number
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

export function summarize(members: Member[], entries: Entry[]) {
  const map = new Map<string, PersonSummary>()
  for (const m of members) map.set(m.id, { memberId: m.id, share: 0, paid: 0, balance: 0, personal: 0 })
  const get = (id: string) => {
    if (!map.has(id)) map.set(id, { memberId: id, share: 0, paid: 0, balance: 0, personal: 0 })
    return map.get(id)!
  }
  const byCategory = Object.fromEntries(CATEGORIES.map(c => [c, 0])) as Record<Category, number>
  let total = 0
  for (const e of entries) {
    if (e.personal) {
      get(e.payerId).personal += e.amount
      continue
    }
    total += e.amount
    byCategory[e.category] += e.amount
    for (const [id, v] of Object.entries(entryPayments(e))) get(id).paid += v
    for (const [id, v] of Object.entries(entryShares(e))) get(id).share += v
  }
  const people = [...map.values()].map(p => ({ ...p, balance: p.paid - p.share }))
  return { people, total, byCategory }
}

export function minimizeTransfers(people: PersonSummary[]): Transfer[] {
  const creditors = people.filter(p => p.balance > 0).map(p => ({ id: p.memberId, left: p.balance }))
  const debtors = people.filter(p => p.balance < 0).map(p => ({ id: p.memberId, left: -p.balance }))


  const out: Transfer[] = []
  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => b.left - a.left)
    debtors.sort((a, b) => b.left - a.left)
    const c = creditors[0]
    const d = debtors[0]
    const amount = Math.min(c.left, d.left)
    out.push({ from: d.id, to: c.id, amount })
    c.left -= amount
    d.left -= amount
    if (c.left === 0) creditors.shift()
    if (d.left === 0) debtors.shift()
  }
  return out
}
