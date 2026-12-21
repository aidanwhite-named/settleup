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
const transfer = (text: string) => screen.getAllByRole('listitem').find(li => li.textContent === text)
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
  edit('금액 입력', '많이')
  key('금액 입력', 'Enter')
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toContain('금액은 숫자로 입력하세요')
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

test('a place alone is saved without an amount, then the amount is added to that row', () => {
  const { onSave } = setup()
  fireEvent.click(cell('새 줄 장소'))
  edit('장소 입력', '편의점')
  key('장소 입력', 'Enter')
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0]).toMatchObject({ place: { name: '편의점' }, amount: 0, at: '2027-01-10T15:00', tripId: 't' })
  key('금액 입력', 'Enter')
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(cell('3행 금액').textContent).toBe('')
  fireEvent.click(cell('3행 금액'))
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[1][0]).toMatchObject({ id: onSave.mock.calls[0][0].id, amount: 4500 })
})

test('leaving the new place for the amount cell continues on the saved row', () => {
  const { onSave } = setup()
  fireEvent.click(cell('새 줄 장소'))
  edit('장소 입력', '편의점')
  fireEvent.blur(screen.getByLabelText('장소 입력'), { relatedTarget: cell('새 줄 금액') })
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[1][0]).toMatchObject({ place: { name: '편의점' }, amount: 4500 })
})

test('a row can be deleted with its button or by clearing the place', () => {
  const onDelete = vi.fn()
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const { onSave } = setup({ onDelete })
  fireEvent.click(cell('1행 삭제'))
  expect(ask).not.toHaveBeenCalled()
  expect(onDelete.mock.calls[0][0].id).toBe('r1')
  expect(screen.queryByText('흑돼지집')).toBeNull()
  fireEvent.click(cell('1행 장소'))
  edit('장소 입력', '')
  key('장소 입력', 'Enter')
  expect(onDelete.mock.calls[1][0].id).toBe('r2')
  expect(onSave).not.toHaveBeenCalled()
  ask.mockRestore()
})

test('the first person pays by default; only another payer is marked', () => {
  const { onSave } = setup({ entries: [rows[0], entry({ id: 'other', at: '2027-01-10T16:00', amount: 6000, payerId: 'b' })] })
  expect(screen.queryByRole('group', { name: '낸 사람' })).toBeNull()
  expect(cell('1행 민수').textContent).toBe('10,000')
  expect(cell('2행 지연').textContent).toBe('낸2,000')
  fireEvent.click(cell('새 줄 금액'))
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[0][0].payerId).toBe('a')
})

test('dragging a header edge resizes that column and is remembered', () => {
  HTMLElement.prototype.setPointerCapture = () => {} // jsdom에는 실제 포인터가 없다
  const { unmount } = render(<SheetView trip={trip} entries={rows} />)
  const handle = () => document.querySelector('th[data-col=amount] .col-resize')!
  const width = () => document.querySelectorAll('col')[3].style.width
  fireEvent.pointerDown(handle(), { clientX: 100 })
  fireEvent.pointerMove(handle(), { clientX: 190 })
  fireEvent.pointerUp(handle())
  const wide = width()
  expect(parseInt(wide)).toBeGreaterThanOrEqual(130)
  fireEvent.pointerMove(handle(), { clientX: 300 })
  expect(width()).toBe(wide)
  unmount()
  render(<SheetView trip={trip} entries={rows} />)
  expect(width()).toBe(wide)
  fireEvent.dblClick(handle())
  expect(width()).toBe('84px')
})

test('place search result saves coordinates', async () => {
  const search = vi.fn(async () => [{ name: '흑돼지거리', address: '제주시', lat: 33.51, lng: 126.52 }])
  const { onSave } = setup({ search })
  fireEvent.click(cell('1행 장소'))
  fireEvent.click(screen.getByRole('button', { name: '장소 검색' }))
  fireEvent.click(await screen.findByRole('button', { name: /흑돼지거리/ }))
  await waitFor(() => expect(onSave.mock.calls.some(c => c[0].place.name === '흑돼지거리')).toBe(true))
  expect(onSave.mock.calls.map(c => c[0].place)).toContainEqual({ name: '흑돼지거리', address: '제주시', lat: 33.51, lng: 126.52 })
})

test('read-only sheet has no editable cells', () => {
  render(<SheetView trip={trip} entries={rows} readOnly />)
  expect(screen.queryByRole('button', { name: '1행 금액' })).toBeNull()
  expect(screen.getByRole('cell', { name: '30,000' })).toBeTruthy()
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

const dayTrip = { ...trip, endDate: trip.startDate }
const headers = () => screen.getAllByRole('columnheader').map(h => h.textContent)
const totals = () => screen.getAllByRole('rowheader').map(h => h.textContent)

test('day trips show only place, amount, payer and people', () => {
  setup({ trip: dayTrip })
  expect(headers()).toEqual(['항목', '금액', '민수', '지연', '현우', ''])
  expect(totals()).toEqual(['비용', '낸 돈', '차액'])
})

test('overnight trips add time, category, personal, memo and only the categories in use', () => {
  setup({ entries: [...rows, entry({ id: 'r3', at: '2027-01-10T20:00', amount: 60000, category: 'lodging' })] })
  expect(headers()).toEqual(['일시', '항목', '분류', '금액', '민수', '지연', '현우', '개인', '메모', ''])
  expect(totals()).toEqual(['🍽️ 식사', '🏨 숙소', '비용', '낸 돈', '차액'])
})

test('settlement sits under the expenses in the same table', () => {
  setup({ trip: dayTrip, entries: [entry({ id: 'x', amount: 5000, participantIds: ['b'] }), entry({ id: 'y', amount: 15000, participantIds: ['c'] })] })
  expect(screen.getAllByRole('table')).toHaveLength(1)
  expect(screen.getByRole('row', { name: /^비용/ }).textContent).toBe('비용20,000-5,00015,000')
  expect(screen.getByRole('row', { name: /^차액/ }).textContent).toBe('차액+20,000−5,000−15,000')
  expect(transfer('현우 → 민수 15,000원')).toBeTruthy()
})

test('simple new row: Enter on the place goes to the amount, saved as etc', () => {
  const { onSave } = setup({ trip: dayTrip })
  fireEvent.click(cell('새 줄 장소'))
  edit('장소 입력', '편의점')
  key('장소 입력', 'Enter')
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[1][0]).toMatchObject({ place: { name: '편의점' }, amount: 4500, category: 'etc', createdAt: expect.any(Number) })
})

test('adding a person while a new row is being set up includes them in it', () => {
  const onSave = vi.fn()
  const { rerender } = render(<SheetView trip={trip} entries={[]} onSave={onSave} />)
  fireEvent.click(cell('새 줄 메모'))
  edit('메모 입력', '간식')
  key('메모 입력', 'Enter')
  fireEvent.click(cell('새 줄 지연'))
  rerender(<SheetView trip={{ ...trip, members: [...trip.members, { id: 'd', name: '수아' }] }} entries={[]} onSave={onSave} />)
  fireEvent.click(cell('새 줄 금액'))
  edit('금액 입력', '4000')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[0][0]).toMatchObject({ memo: '간식', participantIds: ['a', 'c', 'd'] })
})

test('a typed place gets its location, keeping its name and edits made meanwhile', async () => {
  let answer: (p: any[]) => void = () => {}
  const search = vi.fn(() => new Promise<any[]>(res => { answer = res }))
  const { onSave } = setup({ entries: [rows[0]], search })
  expect(search).toHaveBeenCalledWith('흑돼지집')
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '15000')
  key('금액 입력', 'Enter')
  answer([{ name: '흑돼지집 본점', address: '제주시', lat: 33.5, lng: 126.5 }])
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
  expect(onSave.mock.calls[1][0]).toMatchObject({ amount: 15000, place: { name: '흑돼지집', address: '제주시', lat: 33.5, lng: 126.5 } })
  expect(search).toHaveBeenCalledTimes(1)
})

test('failed or empty lookups neither save nor repeat', async () => {
  for (const search of [vi.fn(async () => { throw new Error('offline') }), vi.fn(async () => [])]) {
    const onSave = vi.fn()
    const { rerender, unmount } = render(<SheetView trip={trip} entries={[rows[0]]} onSave={onSave} search={search} />)
    await Promise.resolve()
    rerender(<SheetView trip={trip} entries={[{ ...rows[0], memo: 'x' }]} onSave={onSave} search={search} />)
    await new Promise(r => setTimeout(r, 20))
    expect(search).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
    unmount()
  }
})

const blank = (id: string) => ({ id, name: '' })
const slotTrip = { ...dayTrip, members: [trip.members[0], trip.members[1], blank('x'), blank('y')] }

test('blank name slots are shown but never take part in the split', () => {
  const { onSave } = setup({ trip: slotTrip, entries: [entry({ id: 'e', amount: 10000, payerId: 'a', participantIds: ['a', 'b'] })], onMembers: vi.fn() })
  expect(headers()).toEqual(['항목', '금액', '민수', '지연', '', '', ''])
  expect(screen.getByRole('row', { name: /^비용/ }).textContent).toBe('비용10,0005,0005,000')
  expect(transfer('지연 → 민수 5,000원')).toBeTruthy()
  fireEvent.click(cell('새 줄 금액'))
  edit('금액 입력', '4500')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[0][0].participantIds).toEqual(['a', 'b'])
})

test('clicking a blank slot names it; leaving it empty or Escape keeps it blank', () => {
  const onMembers = vi.fn()
  setup({ trip: slotTrip, onMembers })
  fireEvent.click(cell('3번 이름 칸'))
  key('이름 입력', 'Enter')
  fireEvent.click(cell('3번 이름 칸'))
  edit('이름 입력', '수아')
  key('이름 입력', 'Escape')
  expect(onMembers).not.toHaveBeenCalled()
  fireEvent.click(cell('3번 이름 칸'))
  edit('이름 입력', '수아')
  key('이름 입력', 'Tab')
  expect(onMembers.mock.calls[0][0].map((m: any) => m.name)).toEqual(['민수', '지연', '수아', ''])
  fireEvent.click(cell('빈칸 없애기'))
  expect(onMembers.mock.calls[1][0].map((m: any) => m.id)).toEqual(['a', 'b', 'x'])
})

test('the minus button removes a blank slot or an unused person, but not someone who paid', () => {
  const onMembers = vi.fn()
  setup({ trip: slotTrip, entries: [entry({ id: 'e', amount: 10000, payerId: 'a', participantIds: ['a'] })], onMembers })
  fireEvent.click(cell('3번 빈칸 빼기'))
  expect(onMembers.mock.calls[0][0].map((m: any) => m.id)).toEqual(['a', 'b', 'y'])
  fireEvent.click(cell('지연 빼기'))
  expect(onMembers.mock.calls[1][0].map((m: any) => m.id)).toEqual(['a', 'x', 'y'])
  fireEvent.click(cell('민수 빼기'))
  expect(screen.getByRole('alert').textContent).toContain('뺄 수 없습니다')
  expect(onMembers).toHaveBeenCalledTimes(2)
})

test('a name used by expenses cannot be cleared or removed', () => {
  const onMembers = vi.fn()
  setup({ onMembers })
  fireEvent.click(cell('민수 이름 바꾸기'))
  edit('이름 입력', '')
  key('이름 입력', 'Enter')
  expect(screen.getByRole('alert').textContent).toContain('이름을 비울 수 없습니다')
  fireEvent.click(cell('민수 이름 바꾸기'))
  fireEvent.click(cell('이 사람 빼기'))
  expect(screen.getByRole('alert').textContent).toContain('뺄 수 없습니다')
  expect(onMembers).not.toHaveBeenCalled()
})

test('expenses typed before any name are split once names are given, even after an edit', () => {
  const noNames = { ...dayTrip, members: [blank('a'), blank('b'), blank('c')] }
  const onSave = vi.fn()
  const { rerender } = render(<SheetView trip={noNames} entries={[]} onSave={onSave} />)
  fireEvent.click(cell('새 줄 금액'))
  edit('금액 입력', '9000')
  key('금액 입력', 'Enter')
  const saved = onSave.mock.calls[0][0]
  expect(saved).toMatchObject({ amount: 9000, payerId: '', participantIds: [] })
  expect(totals()).toEqual(['합계'])
  const two = { ...noNames, members: [trip.members[0], trip.members[1], blank('c')] }
  rerender(<SheetView trip={two} entries={[saved]} onSave={onSave} />)
  expect(transfer('지연 → 민수 4,500원')).toBeTruthy()
  fireEvent.click(cell('1행 금액'))
  edit('금액 입력', '12000')
  key('금액 입력', 'Enter')
  expect(onSave.mock.calls[1][0]).toMatchObject({ amount: 12000, payerId: '', participantIds: [] })
  rerender(<SheetView trip={trip} entries={[onSave.mock.calls[1][0]]} onSave={onSave} />)
  expect(transfer('지연 → 민수 4,000원')).toBeTruthy()
  expect(transfer('현우 → 민수 4,000원')).toBeTruthy()
})

test('the shared page leaves blank slots out', () => {
  render(<SheetView trip={slotTrip} entries={[]} readOnly />)
  expect(headers()).toEqual(['항목', '금액', '민수', '지연'])
})

test('removing a person who only shared expenses splits them again among the rest', () => {
  const onMembers = vi.fn()
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const { onSave } = setup({ onMembers })
  const remove = () => { fireEvent.click(cell('현우 이름 바꾸기')); fireEvent.click(cell('이 사람 빼기')) }
  remove()
  expect(onSave).not.toHaveBeenCalled()
  expect(onMembers).not.toHaveBeenCalled()
  ask.mockReturnValue(true)
  remove()
  expect(onSave.mock.calls.map(c => [c[0].id, c[0].participantIds])).toEqual([['r1', ['a', 'b']], ['r2', ['a', 'b']]])
  expect(onMembers.mock.calls[0][0].map((m: any) => m.id)).toEqual(['a', 'b'])
  ask.mockRestore()
})

test('simple mode groups moves under their own heading, below the other expenses', () => {
  const move = { from: { name: '대전' }, to: { name: '증평' }, waypoints: [{ name: '청주' }], include: { toll: true, fuel: true }, roundTrip: true, drivers: ['a', 'b'] }
  const list = [
    entry({ id: 'm', at: '2027-01-10T09:00', amount: 20000, category: 'transport', place: { name: '증평' }, move }),
    entry({ id: 'x', at: '2027-01-10T12:00', amount: 30000, category: 'meal', place: { name: '흑돼지집' } }),
    entry({ id: 'p', at: '2027-01-10T13:00', amount: 4000, category: 'transport', place: { name: '주차' } }),
  ]
  setup({ trip: { ...trip, mode: 'simple' }, entries: list })
  const lines = [...document.querySelectorAll('tbody tr')].map(r => r.querySelector('.c-place')!.textContent)
  expect(lines).toEqual(['식사흑돼지집', '', '🚗 이동비', '청주외 1곳2대', '이동주차'])
  expect(document.querySelector('.move-head td.num')!.textContent).toBe('합계 24,000')
  expect(cell('2행 금액').textContent).toBe('20,000')
})

test('a single move does not repeat its amount next to the heading', () => {
  setup({ trip: { ...trip, mode: 'simple' }, entries: [entry({ id: 'p', amount: 4000, category: 'transport', place: { name: '주차' } })] })
  expect(document.querySelector('.move-head')!.textContent).toBe('🚗 이동비')
})

test('only the route button is left under the transfers', () => {
  setup({ trip: { ...trip, mode: 'simple' } })
  expect([...document.querySelectorAll('.sheet-tools button')].map(b => b.textContent)).toEqual(['+ 이동 경로'])
})
