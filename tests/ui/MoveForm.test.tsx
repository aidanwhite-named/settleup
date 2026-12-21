import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { MoveForm } from '../../src/ui/MoveForm'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const entries = [
  entry({ id: 'p1', place: { name: '공항', lat: 33.5, lng: 126.49 } }),
  entry({ id: 'p2', place: { name: '성산', lat: 33.46, lng: 126.94 } }),
]
const ok = { distanceM: 32000, durationS: 2400, tollFare: 3000, taxiFare: 41000, path: [[33.5, 126.49], [33.46, 126.94]] }

function setup(route: any) {
  const onSave = vi.fn()
  render(<MoveForm trip={trip} entries={entries} onSave={onSave} onCancel={() => {}} route={route} />)
  fireEvent.change(screen.getByLabelText('출발지 선택'), { target: { value: '0' } })
  fireEvent.change(screen.getByLabelText('도착지 선택'), { target: { value: '1' } })
  return onSave
}

test('route result fills distance, fuel and default amount', async () => {
  const onSave = setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await screen.findByText('32.0km')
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

test('choosing taxi only sets amount to taxi fare', async () => {
  setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await screen.findByText('32.0km')
  fireEvent.click(screen.getByLabelText('유류비'))
  fireEvent.click(screen.getByLabelText('통행료'))
  fireEvent.click(screen.getByLabelText('택시비'))
  expect((screen.getByLabelText('금액') as HTMLInputElement).value).toBe('41000')
})

test('offline route keeps input and allows manual values', async () => {
  const onSave = setup(vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await screen.findByText('인터넷 연결 후 다시 계산하세요')
  expect((screen.getByLabelText('출발지') as HTMLInputElement).value).toBe('공항')
  const dist = screen.getByLabelText('거리(km)') as HTMLInputElement
  expect(dist.disabled).toBe(false)
  fireEvent.input(dist, { target: { value: '30' } })
  fireEvent.input(screen.getByLabelText('금액'), { target: { value: '8000' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(onSave).toHaveBeenCalled())
  expect(onSave.mock.calls[0][0].amount).toBe(8000)
  expect(onSave.mock.calls[0][0].move.distanceM).toBe(30000)
})

test('at most five waypoints', () => {
  setup(vi.fn())
  const add = screen.getByRole('button', { name: '경유지 추가' }) as HTMLButtonElement
  for (let i = 0; i < 5; i++) fireEvent.click(add)
  expect(add.disabled).toBe(true)
})

test('changing the destination after a route drops the stale route', async () => {
  const onSave = setup(vi.fn(async () => ok))
  fireEvent.click(screen.getByRole('button', { name: '경로 계산' }))
  await screen.findByText('32.0km')
  fireEvent.change(screen.getByLabelText('도착지 선택'), { target: { value: '0' } })
  expect((screen.getByLabelText('택시비') as HTMLInputElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(onSave).toHaveBeenCalled())
  expect(onSave.mock.calls[0][0].move.path).toBeUndefined()
  expect(onSave.mock.calls[0][0].move.taxiFare).toBeUndefined()
})
