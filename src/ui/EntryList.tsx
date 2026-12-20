import { CATEGORY_ICON, type Entry, type Trip } from '../model/types'
import { won } from '../model/validate'

export function dayNumber(trip: Trip, at: string): number {
  const d0 = Date.UTC(+trip.startDate.slice(0, 4), +trip.startDate.slice(5, 7) - 1, +trip.startDate.slice(8, 10))
  const d1 = Date.UTC(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8, 10))
  return Math.round((d1 - d0) / 86400000) + 1
}

export function EntryList(props: { trip: Trip; entries: Entry[]; onEdit(e: Entry): void; onDelete(e: Entry): void }) {
  const { trip, entries } = props
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const groups = new Map<string, Entry[]>()
  for (const e of entries) {
    const d = e.at.slice(0, 10)
    groups.set(d, [...(groups.get(d) ?? []), e])
  }
  if (entries.length === 0) return <p class="muted center">아직 지출이 없어요. 아래 버튼으로 추가하세요.</p>
  return (
    <div class="entry-list">
      {[...groups].map(([date, list]) => (
        <section>
          <h3>{dayNumber(trip, date)}일차 · {date} <span class="muted">{won(list.filter(e => !e.personal).reduce((s, e) => s + e.amount, 0))}</span></h3>
          <ul>
            {list.map(e => (
              <li class="entry" onClick={() => props.onEdit(e)}>
                <span class="icon">{CATEGORY_ICON[e.category]}</span>
                <span class="grow">
                  <strong>{e.move ? `${e.move.from.name || '?'} → ${e.move.to.name || '?'}` : e.place.name}</strong>
                  <small class="muted">
                    {e.at.slice(11, 16)} · {names.get(e.payerId) ?? '?'} 결제
                    {e.personal ? ' · 개인' : ` · ${e.participantIds.length}명`}
                    {e.move?.distanceM ? ` · ${(e.move.distanceM / 1000).toFixed(1)}km` : ''}
                    {e.photoIds.length ? ` · 📷${e.photoIds.length}` : ''}
                  </small>
                </span>
                <span class="amount">{won(e.amount)}</span>
                <button type="button" aria-label="삭제" class="ghost" onClick={ev => {
                  ev.stopPropagation()
                  if (confirm('이 지출을 삭제할까요?')) props.onDelete(e)
                }}>🗑</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
