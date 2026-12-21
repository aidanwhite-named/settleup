import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { trip } from './fixtures'
import { entry } from '../settle/helpers'

const overlays: any[] = []
const lines: any[] = []
const fits: any[] = []
let level = 1
let release: () => void
vi.mock('../../src/map/kakao', () => ({
  loadKakao: () => new Promise(resolve => {
    release = () => {
      const k = {
        maps: {
          Map: class { setBounds(b: any) { fits.push(b.pts) } relayout() {} getLevel() { return level } setLevel(l: number) { level = l } },
          LatLng: class { constructor(public la: number, public ln: number) {} },
          LatLngBounds: class { pts: any[] = []; extend(p: any) { this.pts.push([p.la, p.ln]) } },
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
  expect(fits[0]).toEqual(expect.arrayContaining([[33.5, 126.5], [33.4, 126.6]]))
  expect(level).toBe(4)
  // 금액만 바뀌면 지도를 다시 맞추지 않는다
  const n = fits.length
  rerender(<MapView trip={trip} entries={es.map(e => ({ ...e, amount: 9 }))} />)
  await new Promise(r => setTimeout(r, 20))
  expect(fits.length).toBe(n)
})

test('no map when nothing has a location', () => {
  const { container } = render(<MapView trip={trip} entries={[entry({})]} />)
  expect(container.innerHTML).toBe('')
})

test('the full route is written under the map', () => {
  const move = { from: { name: '대전', lat: 36.3, lng: 127.4 }, to: { name: '증평', lat: 36.7, lng: 127.5 }, waypoints: [{ name: '청주' }], include: { toll: true, fuel: true }, roundTrip: true }
  const { container } = render(<MapView trip={trip} entries={[entry({ id: 'm', move })]} />)
  expect([...container.querySelectorAll('.map-routes li')].map(l => l.textContent)).toEqual(['대전 → 청주 → 증평 → 대전'])
})

test('the map stays still until pressed, and is still again after pressing elsewhere', () => {
  render(<MapView trip={trip} entries={[entry({ id: 'a', place: { name: 'A', lat: 33.5, lng: 126.5 } })]} />)
  const lock = () => screen.queryByRole('button', { name: '눌러서 지도 움직이기' })
  fireEvent.click(lock()!)
  expect(lock()).toBeNull()
  fireEvent.pointerDown(document.querySelector('.map-box')!)
  expect(lock()).toBeNull()
  fireEvent.pointerDown(document.body)
  expect(lock()).toBeTruthy()
})
