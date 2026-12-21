import 'fake-indexeddb/auto'
import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { newTrip } from '../../src/model/types'
import { deleteTrip, getPhoto, getTrip, saveTrip } from '../../src/store/db'
import { exportTrip, importTrip } from '../../src/store/backup'
import { buildSnapshot } from '../../src/share/snapshot'
import { PhotoAlbum } from '../../src/ui/PhotoAlbum'
import { TripDetail } from '../../src/ui/TripDetail'

vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))
vi.mock('../../src/photo/resize', () => ({ resizeImage: async (f: File) => { if (f.name === 'broken.heic') throw new Error('x'); return f } }))
URL.createObjectURL = () => 'blob:x'
URL.revokeObjectURL = () => {}

const jpg = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

test('receipts and trip photos are stored with the trip, shared, backed up and deleted', async () => {
  const t = newTrip('나들이', '2027-04-10', '2027-04-10', ['민수'])
  await saveTrip(t)
  render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.change(await screen.findByLabelText('여행 사진 올리기'), { target: { files: [jpg('a.jpg'), jpg('broken.heic'), jpg('b.jpg')] } })
  expect((await screen.findByRole('alert')).textContent).toContain('사진 1장을 넣지 못했어요')
  fireEvent.change(screen.getByLabelText('영수증 올리기'), { target: { files: [jpg('r.jpg')] } })
  await waitFor(async () => expect((await getTrip(t.id))!.photos?.map(p => p.kind)).toEqual(['trip', 'trip', 'receipt']))
  const [first] = (await getTrip(t.id))!.photos!

  const snap = await buildSnapshot(t.id, async b => b)
  expect(Object.keys(snap.photos)).toHaveLength(3)
  const copy = await importTrip(await exportTrip(t.id))
  const copied = (await getTrip(copy))!.photos!
  expect(copied.map(p => p.kind)).toEqual(['trip', 'trip', 'receipt'])
  expect(copied[0].id).not.toBe(first.id)
  expect(await getPhoto(copied[0].id)).toBeTruthy()

  fireEvent.click(await screen.findByRole('button', { name: '1번째 여행 사진 크게 보기' }))
  fireEvent.click(screen.getByRole('button', { name: '이 사진 지우기' }))
  await waitFor(async () => expect(await getPhoto(first.id)).toBeUndefined())
  expect((await getTrip(t.id))!.photos).toHaveLength(2)

  await deleteTrip(copy)
  expect(await getPhoto(copied[0].id)).toBeUndefined()
})

test('the shared view only shows photos', async () => {
  render(<PhotoAlbum entries={[]} photos={[{ id: 'p', kind: 'trip' }]} photoUrl={async () => 'data:image/jpeg;base64,eA=='} />)
  fireEvent.click(await screen.findByRole('button', { name: '1번째 여행 사진 크게 보기' }))
  expect(screen.queryByRole('button', { name: '이 사진 지우기' })).toBeNull()
  expect(screen.queryByText('영수증')).toBeNull()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('fetch', async () => ({ blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }))
  let saved = ''
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved = this.download })
  fireEvent.click(screen.getByRole('button', { name: '이 기기에 저장' }))
  await waitFor(() => expect(saved).toBe('여행 사진.jpg'))
  click.mockRestore()
  vi.unstubAllGlobals()
  expect(screen.queryByLabelText('여행 사진 올리기')).toBeNull()
})
