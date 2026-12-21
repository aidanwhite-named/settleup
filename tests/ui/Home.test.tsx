import 'fake-indexeddb/auto'
import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { newTrip } from '../../src/model/types'
import { getTrip, listEntries, listTrips, saveEntry, saveTrip } from '../../src/store/db'
import { rememberTrip, resolveHomeTrip } from '../../src/ui/Home'
import { TripDetail } from '../../src/ui/TripDetail'
import { entry } from '../settle/helpers'

vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))

test('home makes one day trip when empty, then reopens the last opened trip', async () => {
  const first = await resolveHomeTrip()
  expect(await resolveHomeTrip()).toBe(first)
  expect(await listTrips()).toHaveLength(1)
  const later = newTrip('제주', '2099-01-01', '2099-01-02', ['나'])
  await saveTrip(later)
  rememberTrip(first)
  expect(await resolveHomeTrip()).toBe(first)
  rememberTrip('없는 여행')
  expect(await resolveHomeTrip()).toBe(later.id)
})

test('switching modes keeps the data, and a new day trip date moves its expenses', async () => {
  const t = newTrip('나들이', '2027-01-10', '2027-01-10', ['민수'])
  await saveTrip(t)
  const saved = entry({ id: 'e1', tripId: t.id, amount: 5000, payerId: t.members[0].id, participantIds: [t.members[0].id], memo: '메모', category: 'ticket' })
  await saveEntry(saved)
  const { rerender } = render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: '상세' }))
  expect(await screen.findByRole('columnheader', { name: '일시' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '간단' }))
  await waitFor(() => expect(screen.queryByRole('columnheader', { name: '일시' })).toBeNull())
  expect(await listEntries(t.id)).toEqual([saved])

  const go = vi.fn()
  rerender(<TripDetail tripId={t.id} settings go={go} />)
  fireEvent.input(screen.getByLabelText('시작일'), { target: { value: '2027-01-08' } })
  fireEvent.click(screen.getByRole('button', { name: '설정 저장' }))
  await waitFor(() => expect(go).toHaveBeenCalled())
  expect((await listEntries(t.id))[0].at).toBe('2027-01-08T12:00')
  expect((await getTrip(t.id))!.startDate).toBe('2027-01-08')
})

test('names typed one after another are all kept, and an unused old default trip gets blank slots', async () => {
  const t = newTrip('나들이', '2027-02-10', '2027-02-10', ['나'])
  await saveTrip(t)
  render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: '1번 이름 칸' }))
  for (const name of ['민수', '지연']) {
    fireEvent.input(screen.getByLabelText('이름 입력'), { target: { value: name } })
    fireEvent.keyDown(screen.getByLabelText('이름 입력'), { key: 'Tab' })
  }
  await waitFor(async () => expect((await getTrip(t.id))!.members.map(m => m.name)).toEqual(['민수', '지연', '', '', '', '']))
})
