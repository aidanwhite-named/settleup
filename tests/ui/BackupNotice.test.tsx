import { render, screen } from '@testing-library/preact'
import { BackupNotice } from '../../src/ui/BackupNotice'
import { trip } from './fixtures'

test('always offers a backup, and reminds a week after the last one', () => {
  const now = new Date('2027-01-20T00:00:00Z')
  const { rerender } = render(<BackupNotice trip={{ ...trip, lastBackupAt: '2027-01-10T00:00:00Z' }} now={now} onBackup={() => {}} />)
  expect(screen.getByText(/백업한 지 7일이 지났어요/)).toBeTruthy()
  rerender(<BackupNotice trip={{ ...trip, lastBackupAt: '2027-01-19T00:00:00Z' }} now={now} onBackup={() => {}} />)
  expect(screen.getByText('이 브라우저에 자동 저장돼요')).toBeTruthy()
  expect(screen.getByRole('button', { name: '백업 파일 저장' })).toBeTruthy()
})
