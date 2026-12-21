import { render, screen, fireEvent } from '@testing-library/preact'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

vi.mock('../../src/map/kakao', () => ({ loadKakao: () => Promise.reject(new Error('offline')), searchPlaces: async () => [] }))
vi.mock('../../src/share/client', () => ({
  loadShared: async () => ({
    version: 1, trip, photos: { p: 'data:image/png;base64,AAAA' }, publishedAt: '2027-01-12T00:00:00Z',
    entries: [entry({ id: 'x', amount: 30000, place: { name: '흑돼지집', lat: 33.5, lng: 126.5 }, photoIds: ['p'] })],
  }),
}))

import { SharePage } from '../../src/ui/SharePage'

test('share page shows settlement, map and the expense sheet together', async () => {
  render(<SharePage id="abc" />)
  expect(await screen.findByRole('row', { name: /비용/ })).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(trip.name)
  expect(screen.queryByText(/기준/)).toBeNull()
  expect(screen.getByRole('cell', { name: /흑돼지집/ })).toBeTruthy()
  expect(await screen.findByText(/지도를 불러올 수 없어요/)).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: '흑돼지집 영수증 크게 보기' }))
  expect(screen.getByRole('dialog', { name: '사진' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '+ 사람' })).toBeNull()
})
