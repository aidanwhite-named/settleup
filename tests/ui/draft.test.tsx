import 'fake-indexeddb/auto'
import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { newTrip } from '../../src/model/types'
import { getTrip, listEntries, saveEntry, saveTrip } from '../../src/store/db'
import { removeTrip } from '../../src/store/tripOps'
import { TripDetail } from '../../src/ui/TripDetail'
import { entry } from '../settle/helpers'

vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const type = (label: string, v: string) => fireEvent.input(screen.getByLabelText(label), { target: { value: v } })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const drafts = () => Object.keys(localStorage).filter(k => k.startsWith('settleup.draft.'))

async function open(...names: string[]) {
  const t = newTrip('나들이', '2027-03-10', '2027-03-10', names)
  await saveTrip(t)
  const view = render(<TripDetail tripId={t.id} go={() => {}} />)
  await screen.findByRole('button', { name: '+ 이동 경로' })
  return { t, ...view }
}
beforeEach(() => localStorage.clear())

test('a half-written move survives closing, settings and a reload, and follows the new fuel price', async () => {
  const { t, rerender, unmount } = await open('민수', '지연')
  click('+ 이동 경로')
  type('출발지', '대전')
  type('목적지 1', '청주')
  click('+ 목적지')
  type('목적지 2', '증평')
  type('전체 거리(km)', '120')
  expect(value('금액')).toBe('17000')
  fireEvent.click(document.querySelector('.drawer-backdrop')!)
  expect(screen.queryByLabelText('출발지')).toBeNull()

  rerender(<TripDetail tripId={t.id} settings go={() => {}} />)
  const now = (await getTrip(t.id))!
  await saveTrip({ ...now, fuelPricePerL: 2000, members: [...now.members, { id: 'new', name: '현우' }] })
  unmount()
  render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: '이동 경로 이어 쓰기' }))
  expect([value('출발지'), value('목적지 1'), value('목적지 2'), value('전체 거리(km)'), value('금액')]).toEqual(['대전', '청주', '증평', '120', '20000'])
  expect(screen.getByText(/이어서 쓰고 있어요/)).toBeTruthy()

  click('저장')
  await waitFor(async () => expect(await listEntries(t.id)).toHaveLength(1))
  expect((await listEntries(t.id))[0].participantIds).toContain('new')
  await screen.findByRole('button', { name: '+ 이동 경로' })
  expect(drafts()).toEqual([])
})

test('an amount typed by hand is kept, and a removed person is left out', async () => {
  const { t, unmount } = await open('민수', '지연', '현우')
  click('+ 이동 경로')
  type('목적지 1', '청주')
  type('전체 거리(km)', '120')
  type('금액', '9999')
  fireEvent.click(screen.getByRole('checkbox', { name: '민수' }))
  click('닫기')
  unmount()
  const now = (await getTrip(t.id))!
  await saveTrip({ ...now, fuelPricePerL: 2000, members: now.members.filter(m => m.name !== '지연') })
  render(<TripDetail tripId={t.id} go={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: '이동 경로 이어 쓰기' }))
  expect(value('금액')).toBe('9999')
  click('저장')
  await waitFor(async () => expect(await listEntries(t.id)).toHaveLength(1))
  expect((await listEntries(t.id))[0].participantIds).toEqual([t.members[2].id])
})

test('clearing starts over, opening without typing leaves nothing, and deleting the trip drops its drafts', async () => {
  const { t } = await open('민수')
  click('+ 이동 경로')
  expect(screen.queryByRole('button', { name: '비우기' })).toBeNull()
  expect(drafts()).toEqual([])
  type('출발지', '대전')
  click('비우기')
  expect(value('출발지')).toBe('')
  expect(drafts()).toEqual([])
  type('출발지', '서울')
  expect(drafts()).toHaveLength(1)
  await removeTrip(t)
  expect(drafts()).toEqual([])
})

test('an expense being edited keeps its own draft and can be put back', async () => {
  const t = newTrip('나들이', '2027-03-10', '2027-03-10', ['민수'])
  const id = t.members[0].id
  await saveTrip(t)
  await saveEntry(entry({ id: 'e9', tripId: t.id, amount: 5000, payerId: id, participantIds: [id] }))
  render(<TripDetail tripId={t.id} go={() => {}} />)
  const more = async () => fireEvent.click(await screen.findByTitle(/^상세\(/))
  await more()
  type('금액', '7000')
  click('닫기')
  await more()
  expect(value('금액')).toBe('7000')
  click('되돌리기')
  expect(value('금액')).toBe('5000')
  expect((await listEntries(t.id))[0].amount).toBe(5000)
})
