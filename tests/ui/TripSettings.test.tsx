import { render, screen, fireEvent } from '@testing-library/preact'
import { TripSettings } from '../../src/ui/TripSettings'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

test('member used by entries cannot be deleted', () => {
  const onSave = vi.fn()
  render(<TripSettings trip={trip} entries={[entry({ payerId: 'a' }), entry({ payerId: 'b' })]} onSave={onSave} onDeleteTrip={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: '민수 삭제' }))
  expect(screen.getByText('2건의 지출에 포함되어 있어 삭제할 수 없습니다')).toBeTruthy()
  expect(screen.getByDisplayValue('민수')).toBeTruthy()
})

test('unused member can be deleted', () => {
  const onSave = vi.fn()
  render(<TripSettings trip={trip} entries={[entry({ payerId: 'a', participantIds: ['a'] })]} onSave={onSave} onDeleteTrip={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: '현우 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '설정 저장' }))
  expect(onSave.mock.calls[0][0].members.map((m: any) => m.name)).toEqual(['민수', '지연'])
})
