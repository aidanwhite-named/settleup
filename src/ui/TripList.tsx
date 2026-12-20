import { useEffect, useState } from 'preact/hooks'
import { newTrip, type Trip } from '../model/types'
import { listTrips, saveTrip } from '../store/db'
import { importTrip } from '../store/backup'

export function TripList(props: { go(hash: string): void }) {
  const [trips, setTrips] = useState<Trip[]>([])
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [people, setPeople] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => { listTrips().then(setTrips) }, [])

  const create = async (ev: Event) => {
    ev.preventDefault()
    const names = people.split(/[,，\n]/).map(s => s.trim()).filter(Boolean)
    if (!name.trim() || !start || names.length === 0) return setMsg('여행 이름, 시작일, 일행을 입력하세요')
    const t = newTrip(name.trim(), start, end && end >= start ? end : start, names)
    await saveTrip(t)
    props.go(`#/trip/${t.id}/entries`)
  }
  const restore = async (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    try {
      const id = await importTrip(JSON.parse(await f.text()))
      props.go(`#/trip/${id}/entries`)
    } catch (e) {
      setMsg('백업 파일을 읽지 못했습니다')
    }
  }

  return (
    <main class="page">
      <header class="top"><h1>여행 정산</h1></header>
      <ul class="trip-list">
        {trips.map(t => (
          <li>
            <a href={`#/trip/${t.id}/entries`}>
              <strong>{t.name}</strong>
              <span class="muted">{t.startDate} ~ {t.endDate} · {t.members.map(m => m.name).join(', ')}</span>
            </a>
          </li>
        ))}
        {trips.length === 0 && <li class="muted">아직 여행이 없어요. 아래에서 만들어 보세요.</li>}
      </ul>
      <form class="card form" onSubmit={create}>
        <h2>새 여행</h2>
        <label class="field">여행 이름<input value={name} onInput={e => setName((e.target as HTMLInputElement).value)} placeholder="제주 2박3일" /></label>
        <div class="row">
          <label class="field grow">시작일<input type="date" value={start} onInput={e => setStart((e.target as HTMLInputElement).value)} /></label>
          <label class="field grow">종료일<input type="date" value={end} onInput={e => setEnd((e.target as HTMLInputElement).value)} /></label>
        </div>
        <label class="field">일행 (쉼표로 구분)<input value={people} onInput={e => setPeople((e.target as HTMLInputElement).value)} placeholder="나, 민수, 지연" /></label>
        {msg && <p class="warn">{msg}</p>}
        <div class="row end"><button type="submit" class="primary">만들기</button></div>
      </form>
      <label class="card restore">
        백업 파일에서 불러오기
        <input type="file" accept="application/json,.json" onChange={e => restore((e.target as HTMLInputElement).files)} />
      </label>
    </main>
  )
}
