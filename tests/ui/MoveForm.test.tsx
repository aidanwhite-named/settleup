import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { MoveForm } from '../../src/ui/MoveForm'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const entries = [
  entry({ id: 'p1', place: { name: '공항', lat: 33.5, lng: 126.49 } }),
  entry({ id: 'p2', place: { name: '성산', lat: 33.46, lng: 126.94 } }),
]
const ok = { distanceM: 32000, durationS: 2400, tollFare: 3000, taxiFare: 41000, path: [[33.5, 126.49], [33.46, 126.94]] }

const spots: Record<string, any> = { 공항: entries[0].place, 성산: entries[1].place }
const search = async (q: string) => [spots[q]]
/** 이름을 적고 검색 결과에서 고른다 */
async function pick(label: string, name: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: `${label} 검색` }))
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name} ·`) }))
}
const shows = (km: string) => waitFor(() => expect((screen.getByLabelText(/거리\(km\)/) as HTMLInputElement).value).toBe(km))

async function setup(route: any, oneWay = true) {
  const onSave = vi.fn()
  render(<MoveForm trip={trip} entries={entries} onSave={onSave} onCancel={() => {}} route={route} search={search} />)
  await pick('출발지', '공항')
  await pick('목적지 1', '성산')
  if (oneWay) fireEvent.click(screen.getByRole('button', { name: '돌아오는 길 빼기' }))
  return onSave
}

test('route result fills distance, fuel and default amount', async () => {
  const onSave = await setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('32.0')
  expect(screen.getByText('4,533원')).toBeTruthy()
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('7533')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  const saved = onSave.mock.calls[0][0]
  expect(saved.category).toBe('transport')
  expect(saved.amount).toBe(7533)
  expect(saved.place.name).toBe('성산')
  expect(saved.move.distanceM).toBe(32000)
  expect(saved.move.path).toHaveLength(2)
})

test('offline route keeps input and allows manual values', async () => {
  const onSave = await setup(vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await screen.findByText('인터넷 연결 후 다시 계산하세요')
  expect((screen.getByLabelText('출발지') as HTMLInputElement).value).toBe('공항')
  const dist = screen.getByLabelText('전체 거리(km)') as HTMLInputElement
  expect(dist.disabled).toBe(false)
  fireEvent.input(dist, { target: { value: '30' } })
  fireEvent.input(screen.getByLabelText('금액'), { target: { value: '8000' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(onSave).toHaveBeenCalled())
  expect(onSave.mock.calls[0][0].amount).toBe(8000)
  expect(onSave.mock.calls[0][0].move.distanceM).toBe(30000)
})

test('at most six destinations', async () => {
  await setup(vi.fn())
  const add = screen.getByRole('button', { name: '+ 목적지' }) as HTMLButtonElement
  for (let i = 0; i < 5; i++) fireEvent.click(add)
  expect(add.disabled).toBe(true)
})

test('changing the destination after a route drops the stale route', async () => {
  const onSave = await setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('32.0')
  await pick('목적지 1', '공항')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(onSave).toHaveBeenCalled())
  expect(onSave.mock.calls[0][0].move.path).toBeUndefined()
})

test('a new move counts the way back to the start by default, and one way can be chosen', async () => {
  const route = vi.fn(async (from: any, to: any) => (from.name === '성산' && to.name === '공항' ? { ...ok, distanceM: 30000, tollFare: 1000 } : ok))
  const onSave = await setup(route, false)
  fireEvent.click(screen.getByRole('button', { name: '+ 목적지' }))
  await pick('목적지 2', '성산')
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('62.0')
  expect(route.mock.calls.map((c: any) => [c[0].name, c[1].name, c[2].length])).toEqual([['공항', '성산', 1], ['성산', '공항', 0]])
  expect(screen.getByText('가는 길 32.0km + 돌아오는 길 30.0km')).toBeTruthy()
  expect((screen.getByLabelText('통행료 금액') as HTMLInputElement).value).toBe('4000')
  fireEvent.click(screen.getByRole('button', { name: '돌아오는 길 빼기' }))
  await shows('32.0')
  fireEvent.click(screen.getByRole('button', { name: '+ 출발지로 돌아오기' }))
  await shows('62.0')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 12783, move: { roundTrip: true, distanceM: 62000 } })
})

test('Enter in a destination searches and keeps the form open; typed names are located when calculating', async () => {
  const onSave = vi.fn()
  const search = vi.fn(async (q: string) => [{ name: q + ' 본점', address: '제주', lat: 33.4, lng: 126.6 }])
  const route = vi.fn(async () => ok)
  render(<MoveForm trip={trip} entries={entries} onSave={onSave} onCancel={() => {}} route={route as any} search={search} />)
  fireEvent.click(screen.getByRole('button', { name: '+ 목적지' }))
  for (const [label, v] of [['출발지', 'a'], ['목적지 1', 'b'], ['목적지 2', 'c']]) fireEvent.input(screen.getByLabelText(label), { target: { value: v } })
  expect(fireEvent.keyDown(screen.getByLabelText('목적지 1'), { key: 'Enter' })).toBe(false)
  expect(await screen.findByRole('button', { name: /b 본점/ })).toBeTruthy()
  expect(fireEvent.keyDown(screen.getByLabelText('금액'), { key: 'Enter' })).toBe(false)
  expect(onSave).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('64.0')
  expect((route.mock.calls as any)[0][2]).toMatchObject([{ name: 'b', lat: 33.4 }])
})

test('a move saved before round trips existed stays one way', () => {
  const old = entry({ id: 'm', move: { from: entries[0].place, to: entries[1].place, waypoints: [], include: { toll: true, fuel: true, taxi: false }, distanceM: 32000 } })
  render(<MoveForm trip={trip} entries={entries} initial={old} onSave={() => {}} onCancel={() => {}} />)
  expect(screen.getByRole('button', { name: '+ 출발지로 돌아오기' })).toBeTruthy()
})

test('the amount equals the fuel and toll shown on screen', async () => {
  await setup(vi.fn(async () => ({ ...ok, distanceM: 32049 })))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('32.0')
  expect(screen.getByText('4,533원')).toBeTruthy()
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('7533')
})

test('several cars multiply the cost and each has its own payer', async () => {
  const onSave = await setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('32.0')
  expect(screen.queryByText('택시비')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '차량 늘리기' }))
  fireEvent.click(screen.getByRole('button', { name: '차량 늘리기' }))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe(String(7533 * 3))
  fireEvent.click(screen.getByRole('button', { name: '차량 줄이기' }))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe(String(7533 * 2))
  expect((screen.getByLabelText('2호차 낸 사람') as unknown as HTMLSelectElement).value).toBe('b')
  fireEvent.change(screen.getByLabelText('2호차 낸 사람'), { target: { value: 'c' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 15066, payerId: 'a', move: { drivers: ['a', 'c'], tollFare: 3000 } })
})

test('reopening a saved move updates the amount with the cars, unless it was typed by hand', () => {
  const move = { from: entries[0].place, to: entries[1].place, waypoints: [], include: { toll: true, fuel: true }, distanceM: 32000, tollFare: 3000, roundTrip: true }
  const open = (amount: number) => render(<MoveForm trip={trip} entries={entries} initial={entry({ id: 'm', amount, move })} onSave={() => {}} onCancel={() => {}} />)
  const { unmount } = open(7533)
  fireEvent.click(screen.getByRole('button', { name: '차량 늘리기' }))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('15066')
  unmount()
  open(8000)
  fireEvent.click(screen.getByRole('button', { name: '차량 늘리기' }))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('8000')
})

test('destinations can be reordered by dragging or with the arrow keys, and the route is recalculated', async () => {
  HTMLElement.prototype.setPointerCapture = () => {} // jsdom에는 실제 포인터가 없다
  const route = vi.fn(async (..._: any[]) => ok)
  await setup(route)
  const names = () => [1, 2, 3].map(n => (screen.getByLabelText(`목적지 ${n}`) as HTMLInputElement).value)
  expect(screen.queryByRole('button', { name: '목적지 1 순서 바꾸기' })).toBeNull()
  for (const n of [2, 3]) {
    fireEvent.click(screen.getByRole('button', { name: '+ 목적지' }))
    await pick(`목적지 ${n}`, n === 2 ? '공항' : '성산')
  }
  fireEvent.input(screen.getByLabelText('목적지 3'), { target: { value: '카페' } })
  // jsdom에는 배치가 없으므로 각 줄의 높이를 정해 준다
  document.querySelectorAll('.stop').forEach((el, i) => { el.getBoundingClientRect = () => ({ top: i * 50, height: 40 }) as DOMRect })
  const grip = (n: number) => screen.getByRole('button', { name: `목적지 ${n} 순서 바꾸기` })
  fireEvent.pointerDown(grip(1), { clientY: 70 })
  fireEvent.pointerMove(grip(1), { clientY: 175 })
  fireEvent.pointerUp(grip(1))
  expect(names()).toEqual(['공항', '카페', '성산'])
  expect(route).not.toHaveBeenCalled()
  fireEvent.keyDown(grip(3), { key: 'ArrowUp' })
  expect(names()).toEqual(['공항', '성산', '카페'])

  fireEvent.click(screen.getByRole('button', { name: '목적지 3 빼기' }))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await shows('32.0')
  fireEvent.input(screen.getByLabelText('금액'), { target: { value: '9999' } })
  fireEvent.keyDown(grip(2), { key: 'ArrowUp' })
  await waitFor(() => expect(route).toHaveBeenCalledTimes(2))
  expect(route.mock.calls[1][1].name).toBe('공항')
  await waitFor(() => expect((screen.getByRole('button', { name: '경로 계산' }) as HTMLButtonElement).disabled).toBe(false))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('9999')
})
