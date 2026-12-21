import 'fake-indexeddb/auto'
import { buildSnapshot } from '../../src/share/snapshot'
import { saveTrip, saveEntry, savePhoto } from '../../src/store/db'
import { newTrip } from '../../src/model/types'
import { entry } from '../settle/helpers'

test('snapshot drops private trip fields and embeds photos', async () => {
  const t = { ...newTrip('여수', '2027-04-01', '2027-04-02', ['a']), lastBackupAt: '2027-04-03', share: { id: 's', token: 'secret' } }
  await saveTrip(t)
  const p1 = await savePhoto(new Blob(['1'], { type: 'image/jpeg' }))
  const p2 = await savePhoto(new Blob(['2'], { type: 'image/jpeg' }))
  await saveEntry(entry({ id: 's1', tripId: t.id, photoIds: [p1, p2] }))
  const shrink = vi.fn(async (b: Blob) => b)
  const snap = await buildSnapshot(t.id, shrink)
  expect(snap.version).toBe(1)
  expect('share' in snap.trip).toBe(false)
  expect('lastBackupAt' in snap.trip).toBe(false)
  expect(Object.keys(snap.photos).sort()).toEqual([p1, p2].sort())
  expect(snap.photos[p1].startsWith('data:image/jpeg')).toBe(true)
  expect(shrink).toHaveBeenCalledTimes(2)
})
