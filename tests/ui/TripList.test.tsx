import 'fake-indexeddb/auto'
import { render, screen, fireEvent, waitFor } from '@testing-library/preact'
import { newTrip } from '../../src/model/types'
import { getTrip, listEntries, saveEntry, saveTrip } from '../../src/store/db'
import { TripList } from '../../src/ui/TripList'
import { entry } from '../settle/helpers'

test('past trips show their total and can be deleted after confirming', async () => {
  const t = newTrip('제주', '2027-01-10', '2027-01-12', ['민수'])
  await saveTrip(t)
  await saveEntry(entry({ id: 'e1', tripId: t.id, amount: 30000 }))
  render(<TripList go={() => {}} />)
  expect((await screen.findByRole('link', { name: /제주/ })).getAttribute('href')).toBe(`#/trip/${t.id}/entries`)
  expect(screen.getByText('30,000원')).toBeTruthy()
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  fireEvent.click(screen.getByRole('button', { name: '제주 지우기' }))
  expect(await getTrip(t.id)).toBeTruthy()
  ask.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: '제주 지우기' }))
  await waitFor(() => expect(screen.queryByRole('link', { name: /제주/ })).toBeNull())
  expect(await getTrip(t.id)).toBeUndefined()
  expect(await listEntries(t.id)).toEqual([])
  ask.mockRestore()
})
