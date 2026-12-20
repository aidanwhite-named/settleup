import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { TripList } from './ui/TripList'
import { TripDetail } from './ui/TripDetail'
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

requestPersistence()
render(<App />, document.getElementById('app')!)
