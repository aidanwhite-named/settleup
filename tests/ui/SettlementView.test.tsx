import { render, screen } from '@testing-library/preact'
import { SettlementView } from '../../src/ui/SettlementView'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const now = new Date('2027-01-20T00:00:00Z')
const entries = [
  entry({ amount: 5000, payerId: 'a', participantIds: ['b'] }),
  entry({ amount: 15000, payerId: 'a', participantIds: ['c'] }),
]

test('shows transfers with member names', () => {
  render(<SettlementView trip={{ ...trip, lastBackupAt: '2027-01-19T00:00:00Z' }} entries={entries} now={now} />)
  expect(screen.getByText('현우 → 민수 15,000원')).toBeTruthy()
  expect(screen.getByText('지연 → 민수 5,000원')).toBeTruthy()
})

test('no transfers message', () => {
  render(<SettlementView trip={trip} entries={[]} now={now} readOnly />)
  expect(screen.getByText('정산할 금액이 없습니다')).toBeTruthy()
})

test('backup reminder shows unless read-only', () => {
  const old = { ...trip, lastBackupAt: '2027-01-10T00:00:00Z' }
  const { unmount } = render(<SettlementView trip={old} entries={entries} now={now} />)
  expect(screen.getByText('백업한 지 7일이 지났어요')).toBeTruthy()
  expect(screen.getByRole('button', { name: '백업 파일 저장' })).toBeTruthy()
  unmount()
  render(<SettlementView trip={old} entries={entries} now={now} readOnly />)
  expect(screen.queryByText('백업한 지 7일이 지났어요')).toBeNull()
})
