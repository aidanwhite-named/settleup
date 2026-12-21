import { useState } from 'preact/hooks'
import { blankMember, type Entry, type Member, type Trip } from '../model/types'
import { memberUsage, parseAmount } from '../model/validate'

export function TripSettings(props: { trip: Trip; entries: Entry[]; onSave(t: Trip): void; onDeleteTrip(): void; onCancel?(): void }) {
  const { trip } = props
  const [name, setName] = useState(trip.name)
  const [startDate, setStart] = useState(trip.startDate)
  const [endDate, setEnd] = useState(trip.endDate)
  const [members, setMembers] = useState<Member[]>(trip.members)
  const [fuelText, setFuelText] = useState(String(trip.fuelPricePerL))
  const [kmText, setKmText] = useState(String(trip.kmPerL))
  const [msg, setMsg] = useState('')

  const remove = (m: Member) => {
    const n = memberUsage(m.id, props.entries)
    if (n > 0) return setMsg(`${n}건의 지출에 포함되어 있습니다. 표에서 이름을 누르고 '빼기'를 쓰세요`)
    setMsg('')
    setMembers(members.filter(x => x.id !== m.id))
  }
  const save = (ev: Event) => {
    ev.preventDefault()
    const fuel = parseAmount(fuelText)
    const km = Number(kmText)
    if (!name.trim()) return setMsg('여행 이름을 입력하세요')
    if (members.some(m => !m.name.trim() && memberUsage(m.id, props.entries) > 0)) return setMsg('지출에 포함된 사람의 이름은 비울 수 없습니다')
    if (endDate < startDate) return setMsg('끝나는 날이 시작일보다 빠릅니다')
    if (!fuel || !(km > 0)) return setMsg('유가와 연비를 올바르게 입력하세요')
    props.onSave({ ...trip, name: name.trim(), startDate, endDate, members: members.map(m => ({ ...m, name: m.name.trim() })), fuelPricePerL: fuel, kmPerL: km })
  }

  return (
    <form class="card form" onSubmit={save}>
      <h2>여행 설정</h2>
      <label class="field">여행 이름<input value={name} onInput={e => setName((e.target as HTMLInputElement).value)} /></label>
      <div class="row">
        <label class="field grow">시작일<input type="date" value={startDate} onInput={e => setStart((e.target as HTMLInputElement).value)} /></label>
        <label class="field grow">종료일<input type="date" value={endDate} onInput={e => setEnd((e.target as HTMLInputElement).value)} /></label>
      </div>
      <fieldset class="field">
        <legend>일행</legend>
        <ul class="members">
          {members.map((m, i) => (
            <li key={m.id}>
              <input aria-label={`${m.name || `${i + 1}번 칸`} 이름`} placeholder="이름" value={m.name}
                onInput={e => { const v = (e.target as HTMLInputElement).value; setMembers(members.map(x => (x.id === m.id ? { ...x, name: v } : x))) }} />
              <button type="button" aria-label={`${m.name || `${i + 1}번 칸`} 삭제`} onClick={() => remove(m)}>삭제</button>
            </li>
          ))}
        </ul>
        <div class="row">
          <button type="button" onClick={() => setMembers([...members, blankMember()])}>+ 사람</button>
        </div>
      </fieldset>
      <div class="row">
        <label class="field grow">리터당 유가(원)<input inputMode="numeric" value={fuelText} onInput={e => setFuelText((e.target as HTMLInputElement).value)} /></label>
        <label class="field grow">연비(km/L)<input inputMode="decimal" value={kmText} onInput={e => setKmText((e.target as HTMLInputElement).value)} /></label>
      </div>
      {msg && <p class="warn">{msg}</p>}
      <div class="row end">
        <button type="button" class="danger" onClick={() => { if (confirm('이 여행과 모든 지출·사진을 삭제할까요? 되돌릴 수 없습니다.')) props.onDeleteTrip() }}>여행 삭제</button>
        {props.onCancel && <button type="button" onClick={props.onCancel}>닫기</button>}
        <button type="submit" class="primary">설정 저장</button>
      </div>
    </form>
  )
}
