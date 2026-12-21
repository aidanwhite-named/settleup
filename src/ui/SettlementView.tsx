import type { Entry, Trip } from '../model/types'
import { backupReminderDue } from '../store/backup'
import { SettlementTable } from './SettlementTable'

export function SettlementView(props: { trip: Trip; entries: Entry[]; readOnly?: boolean; now?: Date; onBackup?(): void }) {
  const { trip } = props
  const showBackup = !props.readOnly && backupReminderDue(trip, props.now ?? new Date())
  return (
    <section class="settlement">
      {showBackup && (
        <div class="notice">
          <span>{trip.lastBackupAt ? '백업한 지 7일이 지났어요' : '아직 백업하지 않았어요'}</span>
          <button type="button" onClick={props.onBackup}>백업 파일 저장</button>
        </div>
      )}
      <SettlementTable trip={trip} entries={props.entries} />
    </section>
  )
}
