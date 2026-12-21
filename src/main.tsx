import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Home } from './ui/Home'
import { TripList } from './ui/TripList'
import { TripDetail } from './ui/TripDetail'
import { SharePage } from './ui/SharePage'
import { requestPersistence } from './store/db'
import { startSync } from './sync/auto'
import { STORAGE_ERROR } from './store/backend'
import '@fontsource-variable/hahmlet'
import 'wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.css'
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

/** 폴더 저장이 실패하면 적은 내용이 사라질 수 있으므로 바로 알린다 */
function StorageAlert() {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const on = () => setFailed(true)
    addEventListener(STORAGE_ERROR, on)
    return () => removeEventListener(STORAGE_ERROR, on)
  }, [])
  if (!failed) return null
  return (
    <div class="storage-alert" role="alert">
      <span>폴더에 저장하지 못했어요. 바탕 화면의 '여행 정산'을 다시 실행한 뒤 새로 고치고, 마지막에 적은 내용을 확인하세요.</span>
      <button type="button" onClick={() => location.reload()}>새로 고침</button>
    </div>
  )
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
if (!shared) { requestPersistence(); startSync() }
render(shared ? <SharePage id={decodeURIComponent(shared[1])} /> : <><StorageAlert /><App /></>, document.getElementById('app')!)
