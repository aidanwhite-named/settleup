import { render, screen, within } from '@testing-library/preact'
import { SettlementTable } from '../../src/ui/SettlementTable'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

test('one table with category columns, totals row and transfers', () => {
  render(<SettlementTable trip={trip} entries={[
    entry({ amount: 5000, payerId: 'a', participantIds: ['b'], category: 'meal' }),
    entry({ amount: 15000, payerId: 'a', participantIds: ['c'], category: 'ticket' }),
  ]} />)
  const table = screen.getByRole('table')
  for (const h of ['식사', '입장료', '이동', '기타', '쓴 몫', '낸 돈', '차액']) expect(within(table).getByRole('columnheader', { name: h })).toBeTruthy()
  const totalRow = within(table).getByRole('row', { name: /합계/ })
  expect(totalRow.textContent).toContain('20,000원')
  expect(screen.getByText('현우 → 민수 15,000원')).toBeTruthy()
  expect(within(table).queryByRole('columnheader', { name: '개인 비용' })).toBeNull()
})
