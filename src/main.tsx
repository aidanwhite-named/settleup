import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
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
  if (m) return <TripDetail tripId={m[1]} tab={m[2] as any} go={go} />
  return <TripList go={go} />
}

const shared = /^\/s\/([^/]+)\/?$/.exec(location.pathname)
if (!shared) requestPersistence()
render(shared ? <SharePage id={decodeURIComponent(shared[1])} /> : <App />, document.getElementById('app')!)
