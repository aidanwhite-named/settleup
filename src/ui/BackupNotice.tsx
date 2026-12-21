import type { Trip } from '../model/types'
import { backupReminderDue } from '../store/backup'

export function BackupNotice(props: { trip: Trip; onBackup(): void; now?: Date }) {
  const { trip } = props
  const due = backupReminderDue(trip, props.now ?? new Date())
  return (
    <div class="notice">
      <span>이 브라우저에 자동 저장돼요{due && (trip.lastBackupAt ? ' · 백업한 지 7일이 지났어요' : ' · 아직 백업하지 않았어요')}</span>
      <button type="button" onClick={props.onBackup}>백업 파일 저장</button>
    </div>
  )
}
