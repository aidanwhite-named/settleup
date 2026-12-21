import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { SheetView } from '../../src/ui/SheetView'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const rows = [
  entry({ id: 'r1', at: '2027-01-10T12:00', amount: 30000, place: { name: '흑돼지집' } }),
  entry({ id: 'r2', at: '2027-01-10T15:00', amount: 9000, place: { name: '카페' },
    items: [{ id: 'i', name: '케이크', amount: 3000, participantIds: ['a'] }] }),
]

function setup(extra: any = {}) {
  const onSave = vi.fn()
  const onDetail = vi.fn()
  render(<SheetView trip={trip} entries={rows} onSave={onSave} onDetail={onDetail} onDelete={() => {}} {...extra} />)
  return { onSave, onDetail }
}
const cell = (name: string) => screen.getByRole('button', { name })
const edit = (label: string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } })
const key = (label: string, k: string) => fireEvent.keyDown(screen.getByLabelText(label), { key: k })

test('editing an amount cell saves on Enter', () => {
  const { onSave } = setup()
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '15,000')
  key('금액 입력', 'Enter')
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0]).toMatchObject({ id: 'r1', amount: 15000 })
})

test('Escape cancels the edit', () => {
  const { onSave } = setup()
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '15000')
  key('금액 입력', 'Escape')
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.queryByLabelText('금액 입력')).toBeNull()
})

test('invalid amount is not saved and shows a warning', () => {
  const { onSave } = setup()
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '0')
  key('금액 입력', 'Enter')
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toContain('금액을 올바르게 입력하세요')
})

test('member cell toggles participation and shows shares', () => {
  const { onSave } = setup()
  expect(cell('1행 지연').textContent).toContain('10,000')
  fireEvent.click(cell('1행 지연'))
  expect(onSave.mock.calls[0][0].participantIds).toEqual(['a', 'c'])
})

test('member cell on an itemized row opens the detail panel', () => {
  const { onSave, onDetail } = setup()
  fireEvent.click(cell('2행 지연'))
  expect(onSave).not.toHaveBeenCalled()
  expect(onDetail).toHaveBeenCalledWith(expect.objectContaining({ id: 'r2' }), 'expense')
})

test('new row waits for an amount, then saves with what was typed', () => {
  const { onSave } = setup()
  fireEvent.click(cell('새 줄 장소'))
  edit('장소 입력', '편의점')
  key('장소 입력', 'Enter')
  expect(onSave).not.toHaveBeenCalled()
  fireEvent.click(cell('새 줄 금액'))
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0]).toMatchObject({ place: { name: '편의점' }, amount: 4500, at: '2027-01-10T15:00', tripId: 't' })
})

test('place search result saves coordinates', async () => {
  const search = vi.fn(async () => [{ name: '흑돼지거리', address: '제주시', lat: 33.51, lng: 126.52 }])
  const { onSave } = setup({ search })
  fireEvent.click(cell('1행 장소'))
  fireEvent.click(screen.getByRole('button', { name: '장소 검색' }))
  fireEvent.click(await screen.findByRole('button', { name: /흑돼지거리/ }))
  await waitFor(() => expect(onSave).toHaveBeenCalled())
  expect(onSave.mock.calls[0][0].place).toEqual({ name: '흑돼지거리', address: '제주시', lat: 33.51, lng: 126.52 })
})

test('read-only sheet has no editable cells', () => {
  render(<SheetView trip={trip} entries={rows} readOnly />)
  expect(screen.queryByRole('button', { name: '1행 금액' })).toBeNull()
  expect(screen.getByText('30,000원')).toBeTruthy()
})

test('a quick second edit builds on the first one before the save comes back', () => {
  const { onSave } = setup()
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '15000')
  key('금액 입력', 'Enter')
  fireEvent.click(cell('1행 지연'))
  expect(onSave).toHaveBeenCalledTimes(2)
  expect(onSave.mock.calls[1][0]).toMatchObject({ amount: 15000, participantIds: ['a', 'c'] })
})

test('Tab moves from the new row place cell to the next cell', () => {
  setup()
  fireEvent.click(cell('새 줄 장소'))
  edit('장소 입력', '편의점')
  key('장소 입력', 'Tab')
  expect(screen.queryByLabelText('장소 입력')).toBeNull()
  expect(screen.getByLabelText('분류 입력')).toBeTruthy()
})

test('a blur arriving after Tab does not close the next editor', () => {
  setup()
  fireEvent.click(cell('새 줄 장소'))
  const input = screen.getByLabelText('장소 입력')
  edit('장소 입력', '편의점')
  key('장소 입력', 'Tab')
  fireEvent.blur(input)
  expect(screen.getByLabelText('분류 입력')).toBeTruthy()
})
