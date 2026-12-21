import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Home } from './ui/Home'
import { TripList } from './ui/TripList'
import { TripDetail } from './ui/TripDetail'
import { SharePage } from './ui/SharePage'
import { requestPersistence } from './store/db'
import './styles.css'

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/')
  useEffect(() => {
    const on = () => setHash(location.hash || '#/')
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash
}

function App() {
  const hash = useHash()
  const go = (h: string) => { location.hash = h }
  const m = /^#\/trip\/([^/]+)\/(entries|settle|map|settings)$/.exec(hash)
  if (m) return <TripDetail key={m[1]} tripId={m[1]} settings={m[2] === 'settings'} go={go} />
  if (hash === '#/trips') return <TripList go={go} />
  // 뒤로 가기가 첫 화면에 걸리지 않도록 주소를 바꿔치기한다
  return <Home key={hash} open={id => location.replace(`#/trip/${id}/entries`)} />
}

const shared = /^\/s\/([^/]+)\/?$/.exec(location.pathname)
if (!shared) requestPersistence()
render(shared ? <SharePage id={decodeURIComponent(shared[1])} /> : <App />, document.getElementById('app')!)
