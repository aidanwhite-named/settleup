import { useState } from 'preact/hooks'
import { hasCoords, newId, type Entry, type MoveInfo, type Place, type Trip } from '../model/types'
import { parseAmount, readAmount, validateEntry, won } from '../model/validate'
import { fuelCost } from '../route/fuel'
import { fetchRoute } from '../route/client'
import { RouteError, type RouteResult } from '../../shared/kakaoRoute'
import { searchPlaces } from '../map/kakao'
import { defaultAt, PhotoField, PlaceSearch } from './EntryForm'
import { ParticipantChecks, PayerSelect } from './PeoplePicker'

type Include = MoveInfo['include']

function previousPlaces(entries: Entry[]): Place[] {
  const seen = new Set<string>()
  const out: Place[] = []
  for (const e of entries) {
    for (const p of [e.move?.from, e.place].filter(Boolean) as Place[]) {
      const key = `${p.name}|${p.lat}|${p.lng}`
      if (hasCoords(p) && !seen.has(key)) { seen.add(key); out.push(p) }
    }
  }
  return out
}

function PrevSelect(props: { label: string; places: Place[]; onPick(p: Place): void }) {
  return (
    <select aria-label={props.label} value="" onChange={e => {
      const v = (e.target as HTMLSelectElement).value
      if (v !== '') props.onPick(props.places[Number(v)])
    }}>
      <option value="">이전 장소에서 선택</option>
      {props.places.map((p, i) => <option value={String(i)}>{p.name}</option>)}
    </select>
  )
}

export function MoveForm(props: {
  trip: Trip
  entries: Entry[]
  initial?: Entry
  onSave(e: Entry): void
  onCancel(): void
  onDelete?(): void
  /** 간단 모드: 일시 칸을 숨긴다 */
  simple?: boolean
  /** 새 기록의 기본 일시 */
  at?: string
  route?: typeof fetchRoute
  search?: (q: string) => Promise<Place[]>
}) {
  const { trip, initial } = props
  const m = initial?.move
  const search = props.search ?? searchPlaces
  const places = previousPlaces(props.entries.filter(e => e.id !== initial?.id))
  const allIds = trip.members.map(x => x.id)

  const [at, setAt] = useState(initial?.at ?? props.at ?? defaultAt(trip))
  const [from, setFrom] = useState<Place>(m?.from ?? { name: '' })
  const [to, setTo] = useState<Place>(m?.to ?? { name: '' })
  const [waypoints, setWaypoints] = useState<Place[]>(m?.waypoints ?? [])
  const [result, setResult] = useState<Omit<RouteResult, 'distanceM'> | null>(
    m && m.durationS !== undefined ? { durationS: m.durationS, tollFare: m.tollFare ?? 0, taxiFare: m.taxiFare ?? 0, path: m.path ?? [] } : null,
  )
  const [kmText, setKmText] = useState(m?.distanceM !== undefined ? (m.distanceM / 1000).toFixed(1) : '')
  const [tollText, setTollText] = useState(m?.tollFare !== undefined ? String(m.tollFare) : '')
  const [include, setInclude] = useState<Include>(m?.include ?? { toll: true, fuel: true, taxi: false })
  const [amountText, setAmountText] = useState(initial?.amount ? String(initial.amount) : '')
  const [manualAmount, setManualAmount] = useState(!!initial)
  const [payerId, setPayerId] = useState(initial?.payerId ?? allIds[0] ?? '')
  const [participantIds, setParticipantIds] = useState(initial?.participantIds ?? allIds)
  const [photoIds, setPhotoIds] = useState(initial?.photoIds ?? [])
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [busy, setBusy] = useState(false)
  const [routeMsg, setRouteMsg] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  const distanceM = kmText.trim() === '' ? undefined : Math.round(Number(kmText) * 1000) || undefined
  const toll = parseAmount(tollText) ?? 0
  const taxi = result?.taxiFare ?? 0
  const fuel = distanceM ? fuelCost(distanceM, trip.fuelPricePerL, trip.kmPerL) : 0
  const autoAmount = (inc: Include, t = toll, f = fuel) => (inc.toll ? t : 0) + (inc.fuel ? f : 0) + (inc.taxi ? taxi : 0)

  const refreshAmount = (inc: Include, t = toll, f = fuel) => {
    if (!manualAmount) setAmountText(String(autoAmount(inc, t, f)))
  }
  const toggle = (k: keyof Include) => {
    const next = { ...include, [k]: !include[k] }
    setInclude(next)
    refreshAmount(next)
  }

  const calc = async () => {
    setBusy(true)
    setRouteMsg('')
    try {
      const r = await (props.route ?? fetchRoute)(from, to, waypoints)
      setResult({ durationS: r.durationS, tollFare: r.tollFare, taxiFare: r.taxiFare, path: r.path })
      setKmText((r.distanceM / 1000).toFixed(1))
      setTollText(String(r.tollFare))
      const f = fuelCost(r.distanceM, trip.fuelPricePerL, trip.kmPerL)
      setManualAmount(false)
      setAmountText(String((include.toll ? r.tollFare : 0) + (include.fuel ? f : 0) + (include.taxi ? r.taxiFare : 0)))
    } catch (e) {
      setRouteMsg(e instanceof RouteError ? e.message : '인터넷 연결 후 다시 계산하세요')
    } finally {
      setBusy(false)
    }
  }

  const save = (ev: Event) => {
    ev.preventDefault()
    const move: MoveInfo = {
      from, to, waypoints, include,
      distanceM,
      durationS: result?.durationS,
      tollFare: toll,
      taxiFare: result?.taxiFare,
      fuelCost: fuel || undefined,
      path: result?.path,
    }
    const entry: Entry = {
      id: initial?.id ?? newId(),
      tripId: trip.id,
      at,
      place: { ...to, name: to.name.trim() || '이동' },
      category: 'transport',
      amount: parseAmount(amountText) ?? 0,
      payerId,
      participantIds,
      personal: false,
      memo,
      photoIds,
      createdAt: initial ? initial.createdAt : Date.now(),
      items: [],
      move,
    }
    const errs = validateEntry(entry, trip)
    if (readAmount(amountText) === null) errs.unshift('금액은 숫자로 입력하세요')
    setErrors(errs)
    if (errs.length === 0) props.onSave(entry)
  }

  // 출발·도착·경유지가 바뀌면 이전 경로 결과(경로선·택시비·시간)는 더 이상 맞지 않으므로 버린다
  const dropRoute = () => {
    if (!result) return
    setResult(null)
    if (include.taxi) {
      const next = { ...include, taxi: false }
      setInclude(next)
      if (!manualAmount) setAmountText(String((next.toll ? toll : 0) + (next.fuel ? fuel : 0)))
    }
  }
  const pickFrom = (p: Place) => { setFrom(p); dropRoute() }
  const pickTo = (p: Place) => { setTo(p); dropRoute() }
  const changeWaypoints = (w: Place[]) => { setWaypoints(w); dropRoute() }
  const setWp = (i: number, p: Place) => changeWaypoints(waypoints.map((w, j) => (j === i ? p : w)))

  return (
    <form class="card form" onSubmit={save}>
      <h2>{initial ? '이동 수정' : '이동 추가'}</h2>
      {!props.simple && <label class="field">
        일시
        <input type="datetime-local" value={at} onInput={e => setAt((e.target as HTMLInputElement).value)} />
      </label>}
      <PlaceSearch label="출발지" value={from} onChange={pickFrom} search={search} />
      <PrevSelect label="출발지 선택" places={places} onPick={pickFrom} />
      {waypoints.map((w, i) => (
        <div class="waypoint">
          <PlaceSearch label={`경유지 ${i + 1}`} value={w} onChange={p => setWp(i, p)} search={search} />
          <PrevSelect label={`경유지 ${i + 1} 선택`} places={places} onPick={p => setWp(i, p)} />
          <button type="button" onClick={() => changeWaypoints(waypoints.filter((_, j) => j !== i))}>경유지 빼기</button>
        </div>
      ))}
      <button type="button" disabled={waypoints.length >= 5} onClick={() => changeWaypoints([...waypoints, { name: '' }])}>경유지 추가</button>
      <PlaceSearch label="도착지" value={to} onChange={pickTo} search={search} />
      <PrevSelect label="도착지 선택" places={places} onPick={pickTo} />

      <button type="button" class="primary" disabled={busy} onClick={calc}>경로 계산</button>
      {routeMsg && <small class="warn">{routeMsg}</small>}

      <div class="route-box">
        <label class="field">
          거리(km)
          <input inputMode="decimal" value={kmText} onInput={e => {
            const v = (e.target as HTMLInputElement).value
            setKmText(v)
            const d = Math.round(Number(v) * 1000) || 0
            refreshAmount(include, toll, d ? fuelCost(d, trip.fuelPricePerL, trip.kmPerL) : 0)
          }} />
        </label>
        {distanceM !== undefined && <span class="big">{(distanceM / 1000).toFixed(1)}km</span>}
        {result && <span class="muted"> · 약 {Math.round(result.durationS / 60)}분</span>}
        <div class="fares">
          <label class="chip"><input type="checkbox" checked={include.fuel} onChange={() => toggle('fuel')} />유류비</label>
          <span>{won(fuel)}</span>
          <label class="chip"><input type="checkbox" checked={include.toll} onChange={() => toggle('toll')} />통행료</label>
          <input aria-label="통행료 금액" inputMode="numeric" value={tollText} onInput={e => {
            const v = (e.target as HTMLInputElement).value
            setTollText(v)
            refreshAmount(include, parseAmount(v) ?? 0)
          }} />
          <label class="chip"><input type="checkbox" checked={include.taxi} onChange={() => toggle('taxi')} disabled={!result} />택시비</label>
          <span>{result ? won(taxi) : '-'}</span>
        </div>
        <small class="muted">유류비 = 거리 ÷ {trip.kmPerL}km/L × {won(trip.fuelPricePerL)}</small>
      </div>

      <label class="field">
        금액
        <input inputMode="numeric" value={amountText} onInput={e => { setManualAmount(true); setAmountText((e.target as HTMLInputElement).value) }} />
      </label>
      <PayerSelect trip={trip} value={payerId} onChange={setPayerId} />
      <ParticipantChecks trip={trip} value={participantIds} onChange={setParticipantIds} />
      <PhotoField value={photoIds} onChange={setPhotoIds} />
      {(!props.simple || memo) && <label class="field">
        메모
        <input value={memo} onInput={e => setMemo((e.target as HTMLInputElement).value)} />
      </label>}
      {errors.length > 0 && <ul class="errors">{errors.map(e => <li>{e}</li>)}</ul>}
      <div class="row end">
        {props.onDelete && <button type="button" class="danger" onClick={() => { if (confirm('이 기록을 삭제할까요?')) props.onDelete!() }}>삭제</button>}
        <button type="button" onClick={props.onCancel}>취소</button>
        <button type="submit" class="primary">저장</button>
      </div>
    </form>
  )
}
