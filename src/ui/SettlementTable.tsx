import { CATEGORIES, CATEGORY_LABEL, type Entry, type Trip } from '../model/types'
import { won } from '../model/validate'
import { settlementMatrix, type MatrixRow } from '../settle/matrix'
import { minimizeTransfers } from '../settle/settle'

const signed = (n: number) => (n > 0 ? `+${won(n)}` : n < 0 ? `−${won(-n)}` : '0원')

export function SettlementTable(props: { trip: Trip; entries: Entry[] }) {
  const { trip, entries } = props
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const nameOf = (id: string) => names.get(id) ?? '(삭제된 사람)'
  const m = settlementMatrix(trip.members, entries)
  const transfers = minimizeTransfers(m.rows)

  const cells = (r: MatrixRow, isTotal = false) => (
    <>
      {CATEGORIES.map(c => <td>{r.byCategory[c] ? won(r.byCategory[c]) : '-'}</td>)}
      <td class="strong sep">{won(r.share)}</td>
      <td>{won(r.paid)}</td>
      <td class={isTotal ? '' : r.balance > 0 ? 'plus' : r.balance < 0 ? 'minus' : ''}>{signed(r.balance)}</td>
      {m.hasPersonal && <td class="muted">{r.personal ? won(r.personal) : '-'}</td>}
    </>
  )

  return (
    <div class="card settle-table">
      <div class="table-scroll">
        <table class="matrix">
          <thead>
            <tr>
              <th>이름</th>
              {CATEGORIES.map(c => <th>{CATEGORY_LABEL[c]}</th>)}
              <th class="sep">쓴 몫</th>
              <th>낸 돈</th>
              <th>차액</th>
              {m.hasPersonal && <th>개인 비용</th>}
            </tr>
          </thead>
          <tbody>
            {m.rows.map(r => <tr><th scope="row">{nameOf(r.memberId)}</th>{cells(r)}</tr>)}
          </tbody>
          <tfoot>
            <tr class="total"><th scope="row">합계</th>{cells(m.total, true)}</tr>
          </tfoot>
        </table>
      </div>
      <h3>보낼 돈</h3>
      {transfers.length === 0 ? (
        <p class="muted">정산할 금액이 없습니다</p>
      ) : (
        <ul class="transfers">
          {transfers.map(t => <li>{`${nameOf(t.from)} → ${nameOf(t.to)} ${won(t.amount)}`}</li>)}
        </ul>
      )}
    </div>
  )
}
