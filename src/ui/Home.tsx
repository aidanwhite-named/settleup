import { useEffect } from 'preact/hooks'
import { newDayTrip } from '../model/types'
import { getTrip, listTrips, saveTrip } from '../store/db'

const LAST = 'settleup:lastTrip'

export function rememberTrip(id: string) {
  try { localStorage.setItem(LAST, id) } catch { /* 저장소를 못 쓰면 최근 날짜의 여행을 연다 */ }
}

/** 첫 화면에서 열 여행: 마지막에 연 여행 → 가장 최근 날짜 → 없으면 오늘 여행을 새로 만든다. */
export async function resolveHomeTrip(): Promise<string> {
  let last: string | null = null
  try { last = localStorage.getItem(LAST) } catch { /* 위와 같음 */ }
  if (last && (await getTrip(last))) return last
  const [recent] = await listTrips()
  if (recent) return recent.id
  const t = newDayTrip()
  await saveTrip(t)
  return t.id
}

export function Home(props: { open(tripId: string): void }) {
  useEffect(() => {
    let alive = true
    resolveHomeTrip().then(id => alive && props.open(id))
    return () => { alive = false }
  }, [])
  return <main class="page"><p class="muted">불러오는 중…</p></main>
}
