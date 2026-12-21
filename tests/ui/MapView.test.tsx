import { render, waitFor } from '@testing-library/preact'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const overlays: any[] = []
const lines: any[] = []
let release: () => void
vi.mock('../../src/map/kakao', () => ({
  loadKakao: () => new Promise(resolve => {
    release = () => {
      const k = {
        maps: {
          Map: class { setBounds() {} panTo() {} },
          LatLng: class { constructor(public la: number, public ln: number) {} },
          LatLngBounds: class { extend() {} },
          Polyline: class { constructor(o: any) { lines.push(o) } setMap() {} },
          CustomOverlay: class { constructor(o: any) { overlays.push(o) } setMap() {} },
        },
      }
      ;(window as any).kakao = k
      resolve(k)
    }
  }),
}))

import { MapView } from '../../src/ui/MapView'

test('entries that arrive before the map loads are still drawn', async () => {
  const { rerender } = render(<MapView trip={trip} entries={[]} />)
  const es = [
    entry({ id: 'a', at: '2027-01-10T09:00', place: { name: 'A', lat: 33.5, lng: 126.5 } }),
    entry({ id: 'b', at: '2027-01-10T12:00', place: { name: 'B', lat: 33.4, lng: 126.6 } }),
  ]
  rerender(<MapView trip={trip} entries={es} />)
  release()
  await waitFor(() => expect(overlays.length).toBeGreaterThanOrEqual(2))
  expect(lines.length).toBeGreaterThanOrEqual(1)
})
