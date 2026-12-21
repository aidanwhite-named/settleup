import { useRef, useState } from 'preact/hooks'
import { hasCoords, newId, type Entry, type MoveInfo, type Place, type Trip } from '../model/types'
import { parseAmount, readAmount, validateEntry, won } from '../model/validate'
import { fuelCost } from '../route/fuel'
import { fetchRoute } from '../route/client'
import { RouteError, type RouteResult } from '../../shared/kakaoRoute'
import { searchPlaces } from '../map/kakao'
import { anchorFor, pickPlace } from '../map/locate'
import { defaultAt, PhotoField, PlaceSearch } from './EntryForm'
import { useDraftStart, useKeepDraft } from './draft'
import { ParticipantChecks, PayerSelect } from './PeoplePicker'

type Include = { toll: boolean; fuel: boolean }
const MAX_STOPS = 6 // 길찾기는 마지막 목적지 앞에 5곳까지 들를 수 있다
const MAX_CARS = 9
const filled = (p: Place) => !!p.name.trim() || hasCoords(p)

export function MoveForm(props: {
  trip: Trip
  entries: Entry[]
  initial?: Entry
  onSave(e: Entry): void
  onCancel(): void
  onDelete?(): void
  /** 쓰던 내용을 보관할 이름. 없으면 보관하지 않는다 */
  draft?: string
  /** 쓰던 내용을 버리고 처음 상태로 다시 연다 */
  onReset?(): void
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
  const allIds = trip.members.map(x => x.id)

  const { init, start, restored } = useDraftStart(props.draft, {
    at: initial?.at ?? props.at ?? defaultAt(trip),
    from: m?.from ?? { name: '' } as Place,
    // 들르는 순서대로 이어 가는 목적지. 저장할 때 마지막 곳이 도착지, 그 앞은 들르는 곳이 된다
    stops: m ? [...m.waypoints, m.to] : [{ name: '' }] as Place[],
    // 새 이동은 출발지로 돌아오는 길까지 계산한다. 예전에 저장한 이동은 마지막 목적지까지 그대로 둔다
    roundTrip: m ? m.roundTrip ?? false : true,
    legs: '',
    result: (m && m.durationS !== undefined ? { durationS: m.durationS, path: m.path ?? [] } : null) as Pick<RouteResult, 'durationS' | 'path'> | null,
    kmText: m?.distanceM !== undefined ? (m.distanceM / 1000).toFixed(1) : '',
    tollText: m?.tollFare !== undefined ? String(m.tollFare) : '',
    include: (m ? { toll: m.include.toll, fuel: m.include.fuel } : { toll: true, fuel: true }) as Include,
    amountText: initial?.amount ? String(initial.amount) : '',
    // 차마다 돈을 낸 사람. 길이가 곧 차의 수
    drivers: m?.drivers ?? [initial?.payerId ?? allIds[0] ?? ''],
    participantIds: initial?.participantIds ?? allIds,
    photoIds: initial?.photoIds ?? [],
    memo: initial?.memo ?? '',
    manualAmount: undefined as boolean | undefined,
  })
  const [at, setAt] = useState(start.at)
  const [from, setFrom] = useState(start.from)
  const [stops, setStops] = useState(start.stops)
  const [roundTrip, setRoundTrip] = useState(start.roundTrip)
  const [legs, setLegs] = useState(start.legs)
  const [result, setResult] = useState(start.result)
  const [kmText, setKmText] = useState(start.kmText)
  const [tollText, setTollText] = useState(start.tollText)
  const [include, setInclude] = useState(start.include)
  // 쓰는 사이 설정에서 지운 사람은 빼고 이어 쓴다
  const [drivers, setDrivers] = useState(() => restored ? start.drivers.map((id, i) => allIds.includes(id) ? id : allIds[i] ?? allIds[0] ?? '') : start.drivers)
  const [participantIds, setParticipantIds] = useState(() => restored ? start.participantIds.filter(id => allIds.includes(id)) : start.participantIds)
  const [photoIds, setPhotoIds] = useState(start.photoIds)
  const [memo, setMemo] = useState(start.memo)
  const [busy, setBusy] = useState(false)
  const [routeMsg, setRouteMsg] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  const distanceM = kmText.trim() === '' ? undefined : Math.round(Number(kmText) * 1000) || undefined
  const toll = parseAmount(tollText) ?? 0
  const fuel = distanceM ? fuelCost(distanceM, trip.fuelPricePerL, trip.kmPerL) : 0
  const cars = drivers.length
  const perCar = (inc: Include, t = toll, f = fuel) => (inc.toll ? t : 0) + (inc.fuel ? f : 0)
  // 금액을 직접 고친 이동은 조건을 바꿔도 덮어쓰지 않는다
  const [manualAmount, setManualAmount] = useState(start.manualAmount ?? (!!initial && initial.amount !== perCar(include) * cars))
  // 이어 쓸 때는 그 사이 바뀐 기름값과 연비로 금액을 다시 맞춘다
  const [amountText, setAmountText] = useState(restored && !manualAmount && start.amountText ? String(perCar(include) * cars) : start.amountText)
  const dirty = useKeepDraft(props.draft, init,
    { at, from, stops, roundTrip, legs, result, kmText, tollText, include, amountText, drivers, participantIds, photoIds, memo, manualAmount: undefined },
    { manualAmount })

  const refreshAmount = (inc: Include, t = toll, f = fuel, n = cars) => {
    if (!manualAmount) setAmountText(String(perCar(inc, t, f) * n))
  }
  const setCars = (n: number) => {
    // 늘어난 차는 아직 운전하지 않는 다음 사람이 낸 것으로 두고, 아래에서 바꿀 수 있게 한다
    const next = drivers.slice(0, n)
    while (next.length < n) next.push(allIds.find(id => !next.includes(id)) ?? allIds[0] ?? '')
    setDrivers(next)
    refreshAmount(include, toll, fuel, n)
  }
  const toggle = (k: keyof Include) => {
    const next = { ...include, [k]: !include[k] }
    setInclude(next)
    refreshAmount(next)
  }

  /** 이름만 적은 곳은 위치를 찾아 채운다. 적은 이름은 그대로 둔다. */
  const locate = async (p: Place): Promise<Place> => {
    if (hasCoords(p)) return p
    if (!p.name.trim()) throw new RouteError(-1, '출발지와 목적지를 적어 주세요')
    const found = pickPlace(await search(p.name.trim()), p.name, anchorFor(props.entries, initial?.id ?? ''))
    if (!found) throw new RouteError(-1, `'${p.name}' 위치를 찾지 못했어요. 🔍로 직접 골라 주세요`)
    return { ...found, name: p.name }
  }

  /** keepAmount: 직접 적은 금액은 덮어쓰지 않는다 */
  const calc = async (round = roundTrip, order = stops, keepAmount = false) => {
    setBusy(true)
    setRouteMsg('')
    try {
      const going = order.filter(filled)
      const [a, ...found] = await Promise.all([from, ...(going.length ? going : [{ name: '' }])].map(locate))
      setFrom(a)
      setStops(found)
      const c = found[found.length - 1]
      const via = found.slice(0, -1)
      const route = props.route ?? fetchRoute
      // 돌아오는 길은 마지막 목적지에서 출발지로 바로 온다
      const [out, back] = await Promise.all([route(a, c, via), round ? route(c, a, []) : null])
      const r = back
        ? {
            distanceM: out.distanceM + back.distanceM,
            durationS: out.durationS + back.durationS,
            tollFare: out.tollFare + back.tollFare,
            path: [...out.path, ...back.path],
          }
        : out
      const km = (d: number) => `${(d / 1000).toFixed(1)}km`
      setLegs(back ? `가는 길 ${km(out.distanceM)} + 돌아오는 길 ${km(back.distanceM)}` : '')
      setResult({ durationS: r.durationS, path: r.path })
      setKmText((r.distanceM / 1000).toFixed(1))
      setTollText(String(r.tollFare))
      const shownM = Math.round(Number((r.distanceM / 1000).toFixed(1)) * 1000) // 화면에 보이는 거리로 계산해 유류비와 합계를 맞춘다
      const f = fuelCost(shownM, trip.fuelPricePerL, trip.kmPerL)
      if (!keepAmount || !manualAmount) {
        setManualAmount(false)
        setAmountText(String(perCar(include, r.tollFare, f) * cars))
      }
    } catch (e) {
      setRouteMsg(e instanceof RouteError ? e.message : '인터넷 연결 후 다시 계산하세요')
    } finally {
      setBusy(false)
    }
  }

  const save = (ev: Event) => {
    ev.preventDefault()
    const going = stops.filter(filled)
    const to = going.pop() ?? { name: '' }
    const move: MoveInfo = {
      from, to, include, roundTrip,
      waypoints: going,
      distanceM,
      durationS: result?.durationS,
      tollFare: toll,
      fuelCost: fuel || undefined,
      path: result?.path,
      ...(cars > 1 ? { drivers } : {}),
    }
    const entry: Entry = {
      id: initial?.id ?? newId(),
      tripId: trip.id,
      at,
      place: { ...to, name: to.name.trim() || '이동' },
      category: 'transport',
      amount: parseAmount(amountText) ?? 0,
      payerId: drivers[0],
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

  // 출발지나 목적지가 바뀌면 이전 경로 결과(경로선·시간)는 더 이상 맞지 않으므로 버린다
  const dropRoute = () => {
    setLegs('')
    setResult(null)
  }
  const chooseTrip = (round: boolean) => {
    if (round === roundTrip) return
    setRoundTrip(round)
    if (result) calc(round) // 이미 계산했으면 바로 다시 계산한다
  }
  const pickFrom = (p: Place) => { setFrom(p); dropRoute() }
  const changeStops = (change: (s: Place[]) => Place[]) => { setStops(change); dropRoute() }

  // 목적지 순서 바꾸기: 끄는 동안 자리를 바로 바꿔 보여 주고, 놓으면 이미 계산한 경로를 새 순서로 다시 계산한다
  const routeBox = useRef<HTMLDivElement>(null)
  const drag = useRef<{ at: number; order: Place[]; moved: boolean } | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const moveTo = (to: number) => {
    const d = drag.current!
    const order = [...d.order]
    order.splice(to, 0, ...order.splice(d.at, 1))
    drag.current = { at: to, order, moved: true }
    setStops(order)
  }
  const drop = () => {
    const d = drag.current
    drag.current = null
    setDragging(null)
    if (!d?.moved) return
    dropRoute()
    if (result) calc(roundTrip, d.order, true)
  }
  const grip = (i: number) => stops.length < 2 ? undefined : {
    disabled: busy,
    onPointerDown: (e: PointerEvent) => {
      if (e.button) return
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      drag.current = { at: i, order: stops, moved: false }
      setDragging(i)
    },
    onPointerMove: (e: PointerEvent) => {
      const d = drag.current
      if (!d || !routeBox.current) return
      const middle = [...routeBox.current.querySelectorAll('.stop')].slice(1).map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 })
      let to = d.at
      while (to < middle.length - 1 && e.clientY > middle[to + 1]) to++
      while (to > 0 && e.clientY < middle[to - 1]) to--
      if (to === d.at) return
      moveTo(to)
      setDragging(to)
    },
    onPointerUp: drop,
    onPointerCancel: drop,
    onKeyDown: (e: KeyboardEvent) => {
      const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
      if (to === i) return
      e.preventDefault()
      if (to < 0 || to >= stops.length) return
      drag.current = { at: i, order: stops, moved: false }
      moveTo(to)
      drop()
      routeBox.current?.querySelectorAll<HTMLElement>('.grip')[to]?.focus()
    },
  }

  return (
    <form class="card form" onSubmit={save} onKeyDown={e => {
      // 적는 도중 엔터를 눌러도 저장되며 닫히지 않게 한다. 저장은 저장 버튼으로만
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault()
    }}>
      <h2>{initial ? '이동 수정' : '이동 추가'}</h2>
      {restored && dirty && <small class="muted">저장하지 않은 내용을 이어서 쓰고 있어요</small>}
      {!props.simple && <label class="field">
        일시
        <input type="datetime-local" value={at} onInput={e => setAt((e.target as HTMLInputElement).value)} />
      </label>}
      <div class="route" ref={routeBox}>
        <PlaceSearch tag="출발" label="출발지" value={from} onChange={pickFrom} search={search} />
        {stops.map((s, i) => (
          <PlaceSearch key={i} tag="목적지" label={`목적지 ${i + 1}`} value={s} search={search} grip={grip(i)} dragging={dragging === i}
            onChange={p => changeStops(all => all.map((x, j) => (j === i ? p : x)))}
            onRemove={stops.length > 1 ? () => changeStops(all => all.filter((_, j) => j !== i)) : undefined} />
        ))}
        <button type="button" class="link add-stop" disabled={stops.length >= MAX_STOPS} onClick={() => changeStops(all => [...all, { name: '' }])}>+ 목적지</button>
      </div>

      {roundTrip
        ? <div class="return-line">
            <span class="stop-tag">도착</span>
            <span class="return-place">{from.name.trim() || '출발지'}<small class="muted">출발지로 돌아옴</small></span>
            <button type="button" class="ghost remove-stop" aria-label="돌아오는 길 빼기" title="마지막 목적지까지만 계산" disabled={busy} onClick={() => chooseTrip(false)}>✕</button>
          </div>
        : <button type="button" class="link add-stop" disabled={busy} onClick={() => chooseTrip(true)}>+ 출발지로 돌아오기</button>}

      <button type="button" class="primary" disabled={busy} onClick={() => calc()}>{busy ? '계산 중…' : '경로 계산'}</button>
      {routeMsg && <small class="warn">{routeMsg}</small>}

      <div class="route-box">
        <div class="fare">
          <span>전체 거리{result && <small class="muted">약 {Math.round(result.durationS / 60)}분</small>}</span>
          <span class="unit">
            <input class="short" aria-label="전체 거리(km)" inputMode="decimal" placeholder="0" value={kmText} onInput={e => {
              const v = (e.target as HTMLInputElement).value
              setKmText(v)
              const d = Math.round(Number(v) * 1000) || 0
              refreshAmount(include, toll, d ? fuelCost(d, trip.fuelPricePerL, trip.kmPerL) : 0)
            }} />km
          </span>
        </div>
        {legs && <small class="muted">{legs}</small>}
        <div class="fare">
          <label><input type="checkbox" checked={include.fuel} onChange={() => toggle('fuel')} />유류비</label>
          <span>{won(fuel)}</span>
        </div>
        <div class="fare">
          <label><input type="checkbox" checked={include.toll} onChange={() => toggle('toll')} />통행료</label>
          <span class="unit">
            <input class="short" aria-label="통행료 금액" inputMode="numeric" placeholder="0" value={tollText} onInput={e => {
              const v = (e.target as HTMLInputElement).value
              setTollText(v)
              refreshAmount(include, parseAmount(v) ?? 0)
            }} />원
          </span>
        </div>
        <div class="fare">
          <span>차량</span>
          <span class="stepper" role="group" aria-label="차량 수">
            <button type="button" aria-label="차량 줄이기" disabled={cars <= 1} onClick={() => setCars(cars - 1)}>−</button>
            <b>{cars}대</b>
            <button type="button" aria-label="차량 늘리기" disabled={cars >= MAX_CARS} onClick={() => setCars(cars + 1)}>+</button>
          </span>
        </div>
        {cars > 1 && <div class="fare total"><span>한 대 {won(perCar(include))} × {cars}대</span><b>{won(perCar(include) * cars)}</b></div>}
        <small class="muted">유류비는 {trip.kmPerL}km/L, 리터당 {won(trip.fuelPricePerL)} 기준</small>
      </div>

      <div class="pair">
        <label class="field">
          금액
          <input class="money" inputMode="numeric" placeholder="0" value={amountText} onInput={e => { setManualAmount(true); setAmountText((e.target as HTMLInputElement).value) }} />
        </label>
        {drivers.map((id, i) => (
          <PayerSelect key={i} trip={trip} value={id} label={cars > 1 ? `${i + 1}호차 낸 사람` : undefined}
            onChange={v => setDrivers(drivers.map((x, j) => (j === i ? v : x)))} />
        ))}
      </div>
      <ParticipantChecks trip={trip} value={participantIds} onChange={setParticipantIds} />
      <PhotoField value={photoIds} onChange={setPhotoIds} />
      {(!props.simple || memo) && <label class="field">
        메모
        <input value={memo} onInput={e => setMemo((e.target as HTMLInputElement).value)} />
      </label>}
      {errors.length > 0 && <ul class="errors">{errors.map(e => <li>{e}</li>)}</ul>}
      <div class="row end form-foot">
        {props.onDelete && <button type="button" class="danger" onClick={() => { if (confirm('이 기록을 삭제할까요?')) props.onDelete!() }}>삭제</button>}
        {dirty && props.onReset && <button type="button" class="ghost" onClick={props.onReset}>{initial ? '되돌리기' : '비우기'}</button>}
        <button type="button" onClick={props.onCancel}>{props.draft ? '닫기' : '취소'}</button>
        <button type="submit" class="primary">저장</button>
      </div>
    </form>
  )
}
