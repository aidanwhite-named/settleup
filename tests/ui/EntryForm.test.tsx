import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { EntryForm } from '../../src/ui/EntryForm'
import { trip } from './fixtures'

function setup(search?: any) {
  const onSave = vi.fn()
  render(<EntryForm trip={trip} onSave={onSave} onCancel={() => {}} search={search} />)
  return onSave
}
const type = (label: string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } })

test('amount with commas is saved as integer', () => {
  const onSave = setup()
  type('금액', '12,000')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0].amount).toBe(12000)
  expect(onSave.mock.calls[0][0].participantIds).toEqual(['a', 'b', 'c'])
})

test('zero amount is rejected', () => {
  const onSave = setup()
  type('금액', '0')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByText('금액을 올바르게 입력하세요')).toBeTruthy()
})

test('items above total block saving', () => {
  const onSave = setup()
  type('금액', '30000')
  fireEvent.click(screen.getByRole('button', { name: '품목 나누기' }))
  fireEvent.click(screen.getByRole('button', { name: '품목 추가' }))
  fireEvent.click(screen.getByRole('button', { name: '품목 추가' }))
  type('품목명 1', '맥주'); type('품목 금액 1', '16000')
  type('품목명 2', '피자'); type('품목 금액 2', '15000')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByText('품목 합계(31,000원)가 총액(30,000원)보다 큽니다')).toBeTruthy()
})

test('search failure still allows saving with name only', async () => {
  const onSave = setup(vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  type('장소', '해녀의집')
  fireEvent.click(screen.getByRole('button', { name: '장소 검색' }))
  await waitFor(() => screen.getByText('장소 검색을 할 수 없어요. 이름만 입력해도 저장됩니다'))
  type('금액', '5000')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave.mock.calls[0][0].place).toEqual({ name: '해녀의집' })
})

test('search result sets coordinates', async () => {
  const onSave = setup(vi.fn(async () => [{ name: '해녀의집', address: '제주시', lat: 33.5, lng: 126.9 }]))
  type('장소', '해녀')
  fireEvent.click(screen.getByRole('button', { name: '장소 검색' }))
  fireEvent.click(await screen.findByRole('button', { name: /해녀의집/ }))
  type('금액', '5000')
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave.mock.calls[0][0].place).toEqual({ name: '해녀의집', address: '제주시', lat: 33.5, lng: 126.9 })
})

test('turning off personal on a saved personal entry splits among everyone again', () => {
  const onSave = vi.fn()
  const initial = { id: 'e', tripId: 't', at: '2027-01-10T12:00', place: { name: '카페' }, category: 'meal' as const, amount: 50000,
    payerId: 'a', participantIds: ['a'], personal: true, memo: '', photoIds: [], items: [] }
  render(<EntryForm trip={trip} initial={initial} onSave={onSave} onCancel={() => {}} />)
  fireEvent.click(screen.getByLabelText('개인 비용 (정산에서 제외)'))
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(onSave.mock.calls[0][0].participantIds).toEqual(['a', 'b', 'c'])
})
