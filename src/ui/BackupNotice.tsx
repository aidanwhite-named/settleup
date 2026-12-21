import type { Trip } from '../model/types'
import { backupReminderDue } from '../store/backup'

export function BackupNotice(props: { trip: Trip; onBackup(): void; now?: Date }) {
  const { trip } = props
  if (!backupReminderDue(trip, props.now ?? new Date())) return null
  return (
    <div class="notice">
      <span>{trip.lastBackupAt ? '백업한 지 7일이 지났어요' : '아직 백업하지 않았어요'}</span>
      <button type="button" onClick={props.onBackup}>백업 파일 저장</button>
    </div>
  )
}
