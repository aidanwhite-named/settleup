import { render, screen } from '@testing-library/preact'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

vi.mock('../../src/ui/useWide', () => ({ useWide: () => true }))
vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))
vi.mock('../../src/share/client', () => ({
  loadShared: async () => ({
    version: 1, trip, photos: {}, publishedAt: '2027-01-12T00:00:00Z',
    entries: [entry({ id: 'x', amount: 30000, place: { name: '흑돼지집' } })],
  }),
}))

import { SharePage } from '../../src/ui/SharePage'

test('wide share page shows settlement, map and the expense sheet together', async () => {
  render(<SharePage id="abc" />)
  expect(await screen.findByRole('row', { name: /합계/ })).toBeTruthy()
  expect(screen.getByText('흑돼지집')).toBeTruthy()
  expect(await screen.findByText(/지도를 불러올 수 없어요/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '동선 지도' })).toBeNull()
})
