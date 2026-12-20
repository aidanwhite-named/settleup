import 'fake-indexeddb/auto'
import { exportTrip, importTrip, backupReminderDue } from '../../src/store/backup'
import { saveTrip, saveEntry, savePhoto, listEntries, getTrip } from '../../src/store/db'
import { newTrip } from '../../src/model/types'
import { entry } from '../settle/helpers'

test('export then import keeps entries and photos under new ids', async () => {
  const t = newTrip('강릉', '2027-03-01', '2027-03-02', ['a', 'b'])
  await saveTrip(t)
  const pid = await savePhoto(new Blob(['img'], { type: 'image/jpeg' }))
  await saveEntry(entry({ id: 'b1', tripId: t.id, amount: 12000, photoIds: [pid] }))
  await saveEntry(entry({ id: 'b2', tripId: t.id, amount: 3000 }))
  const file = await exportTrip(t.id)
  expect(Object.keys(file.photos)).toHaveLength(1)
  expect((await getTrip(t.id))!.lastBackupAt).toBeTruthy()

  const newId = await importTrip(JSON.parse(JSON.stringify(file)))
  expect(newId).not.toBe(t.id)
  const copied = await listEntries(newId)
  expect(copied.map(e => e.amount).sort()).toEqual([12000, 3000].sort())
  expect(copied.every(e => e.id !== 'b1' && e.id !== 'b2')).toBe(true)
  expect(copied.flatMap(e => e.photoIds)).toHaveLength(1)
  expect(copied.flatMap(e => e.photoIds)[0]).not.toBe(pid)
})

test('backupReminderDue after 7 days or never', () => {
  const now = new Date('2027-01-20T00:00:00Z')
  const t = newTrip('x', '2027-01-01', '2027-01-02', ['a'])
  expect(backupReminderDue(t, now)).toBe(true)
  expect(backupReminderDue({ ...t, lastBackupAt: '2027-01-14T00:00:00Z' }, now)).toBe(false)
  expect(backupReminderDue({ ...t, lastBackupAt: '2027-01-12T00:00:00Z' }, now)).toBe(true)
})
