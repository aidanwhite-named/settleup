import { CATEGORIES, CATEGORY_ICON, CATEGORY_LABEL, type Entry, type Trip } from '../model/types'
import { won } from '../model/validate'
import { minimizeTransfers, summarize } from '../settle/settle'
import { backupReminderDue } from '../store/backup'

export function SettlementView(props: { trip: Trip; entries: Entry[]; readOnly?: boolean; now?: Date; onBackup?(): void }) {
  const { trip, entries } = props
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const nameOf = (id: string) => names.get(id) ?? '(삭제된 사람)'
  const s = summarize(trip.members, entries)
  const transfers = minimizeTransfers(s.people)
  const showBackup = !props.readOnly && backupReminderDue(trip, props.now ?? new Date())

  return (
    <section class="settlement">
      {showBackup && (
        <div class="notice">
          <span>{trip.lastBackupAt ? '백업한 지 7일이 지났어요' : '아직 백업하지 않았어요'}</span>
          <button type="button" onClick={props.onBackup}>백업 파일 저장</button>
        </div>
      )}
      <div class="card">
        <h2>보낼 돈</h2>
        {transfers.length === 0 ? (
          <p class="muted">정산할 금액이 없습니다</p>
        ) : (
          <ul class="transfers">
            {transfers.map(t => <li>{`${nameOf(t.from)} → ${nameOf(t.to)} ${won(t.amount)}`}</li>)}
          </ul>
        )}
      </div>
      <div class="card">
        <h2>사람별</h2>
        <table>
          <thead>
            <tr><th>이름</th><th>쓴 몫</th><th>낸 돈</th><th>차액</th><th>개인 비용</th></tr>
          </thead>
          <tbody>
            {s.people.map(p => (
              <tr>
                <td>{nameOf(p.memberId)}</td>
                <td>{won(p.share)}</td>
                <td>{won(p.paid)}</td>
                <td class={p.balance > 0 ? 'plus' : p.balance < 0 ? 'minus' : ''}>
                  {p.balance > 0 ? `+${won(p.balance)}` : p.balance < 0 ? `−${won(-p.balance)}` : '0원'}
                </td>
                <td>{p.personal ? won(p.personal) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="card">
        <h2>분류별</h2>
        <ul class="cats">
          {CATEGORIES.map(c => <li><span>{CATEGORY_ICON[c]} {CATEGORY_LABEL[c]}</span><span>{won(s.byCategory[c])}</span></li>)}
          <li class="total"><span>총 지출</span><span>{won(s.total)}</span></li>
        </ul>
      </div>
    </section>
  )
}
