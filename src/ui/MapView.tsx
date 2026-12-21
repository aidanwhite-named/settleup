import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { namedTrip, resolveEntry, CATEGORY_ICON, type Entry, type Trip } from '../model/types'
import { won } from '../model/validate'
import { loadKakao } from '../map/kakao'
import { buildMapModel, dayColor, dayNumber, entryTitle, hasMapData } from '../map/layout'
import { getPhoto } from '../store/db'

export async function dbPhotoUrl(id: string): Promise<string> {
  const b = await getPhoto(id)
  return b ? URL.createObjectURL(b) : ''
}

/** 이미지 data URL과 blob URL만 화면에 쓴다(공유 데이터에 섞인 javascript: 등 차단) */
export function safePhotoUrl(u: string): string {
  return /^data:image\/(jpeg|png|webp);base64,/.test(u) || u.startsWith('blob:') ? u : ''
}

function EntryCard(props: { trip: Trip; entry: Entry; photoUrl(id: string): Promise<string> }) {
  const trip = namedTrip(props.trip)
  const e = resolveEntry(props.entry, trip)
  const [urls, setUrls] = useState<string[]>([])
  const [big, setBig] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    Promise.all(e.photoIds.map(id => props.photoUrl(id).catch(() => '')))
      .then(u => alive && setUrls(u.map(safePhotoUrl).filter(Boolean)))
    return () => { alive = false }
  }, [e.id])
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  return (
    <div class="entry-card">
      <div class="row between">
        <strong>{CATEGORY_ICON[e.category]} {entryTitle(e)} {e.amount ? won(e.amount) : ''}</strong>
        <span class="muted">{e.at.slice(5, 10).replace('-', '/')} {e.at.slice(11, 16)}</span>
      </div>
      {e.move?.distanceM !== undefined && (
        <small>
          🚗 {(e.move.distanceM / 1000).toFixed(1)}km
          {e.move.drivers && e.move.drivers.length > 1 ? ` · 차 ${e.move.drivers.length}대, 한 대에` : ''}
          {e.move.tollFare ? ` · 통행료 ${won(e.move.tollFare)}` : ''}
          {e.move.fuelCost ? ` · 유류비 ${won(e.move.fuelCost)}` : ''}
        </small>
      )}
      <small class="muted">
        {names.has(e.payerId) && `${[...new Set(e.move?.drivers ?? [e.payerId])].map(id => names.get(id) ?? '?').join(', ')} 결제 · `}{e.personal ? '개인 비용' : e.participantIds.map(id => names.get(id) ?? '?').join(', ')}
      </small>
      {e.items.length > 0 && (
        <small class="muted">{e.items.map(i => `${i.name} ${won(i.amount)}`).join(' · ')}</small>
      )}
      {e.memo && <small>{e.memo}</small>}
      {urls.length > 0 && (
        <div class="thumbs">
          {urls.map(u => (
            <button type="button" class="thumb" aria-label="사진 크게 보기" onClick={() => setBig(u)}>
              <img src={u} alt="영수증·입장권 사진" />
            </button>
          ))}
        </div>
      )}
      {big && (
        <div class="lightbox" role="dialog" aria-label="사진" onClick={() => setBig(null)}>
          <img src={big} alt="영수증·입장권 사진" />
        </div>
      )}
    </div>
  )
}

type MapProps = { trip: Trip; entries: Entry[]; photoUrl?(id: string): Promise<string> }

/** 위치가 있는 기록이 하나도 없으면 아무것도 그리지 않는다. */
export function MapView(props: MapProps) {
  return hasMapData(props.entries) ? <LocatedMap {...props} /> : null
}

// 한 곳뿐이거나 아주 가까울 때 건물 하나만 보이지 않도록 하는 최대 확대 단계
const CLOSEST_LEVEL = 4

function LocatedMap(props: MapProps) {
  const { trip, entries } = props
  const photoUrl = props.photoUrl ?? dbPhotoUrl
  const [pickedDay, setDay] = useState<number | null>(null)
  const fullModel = useMemo(() => buildMapModel(trip, entries), [trip, entries])
  const days = [...new Set([...fullModel.markers, ...fullModel.lines].map(x => x.day))].sort((a, b) => a - b)
  const day = pickedDay !== null && days.includes(pickedDay) ? pickedDay : null
  const [selected, setSelected] = useState<string | null>(null)
  const [mapError, setMapError] = useState("")
  const [mapReady, setMapReady] = useState(false)
  // 화면을 넘기다 지도가 움직이지 않게, 한 번 누른 뒤에만 지도를 움직이고 바깥을 누르면 다시 멈춘다
  const [active, setActive] = useState(false)
  const boxEl = useRef<HTMLDivElement>(null)
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const drawn = useRef<any[]>([])

  const visible = useMemo(
    () => (day === null ? entries : entries.filter(e => dayNumber(trip, e.at) === day)),
    [trip, entries, day],
  )
  const model = useMemo(() => buildMapModel(trip, visible), [trip, visible])
  const orderOf = new Map(fullModel.markers.map(m => [m.entryId, m.order]))

  useEffect(() => {
    let alive = true
    loadKakao()
      .then(kakao => {
        if (!alive || !mapEl.current) return
        mapRef.current = new kakao.maps.Map(mapEl.current, { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 })
        // 지도 준비 후 최신 기록으로 다시 그리도록 상태로 알린다(여기서 draw()를 부르면 처음 렌더 때의 빈 목록으로 그림)
        setMapReady(true)
      })
      .catch(() => alive && setMapError('지도를 불러올 수 없어요(오프라인이거나 지도 키가 없어요).'))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!active) return
    const stop = (e: Event) => { if (!boxEl.current?.contains(e.target as Node)) setActive(false) }
    document.addEventListener('pointerdown', stop)
    return () => document.removeEventListener('pointerdown', stop)
  }, [active])

  const draw = () => {
    const map = mapRef.current
    const kakao = window.kakao
    if (!map || !kakao) return
    drawn.current.forEach(o => o.setMap(null))
    drawn.current = []
    for (const l of model.lines) {
      const path = l.points.map(([la, ln]) => new kakao.maps.LatLng(la, ln))
      drawn.current.push(new kakao.maps.Polyline({
        map, path,
        strokeWeight: l.dashed ? 3 : 5,
        strokeColor: l.color,
        strokeOpacity: l.dashed ? 0.6 : 0.85,
        strokeStyle: l.dashed ? 'shortdash' : 'solid',
      }))
    }
    for (const m of model.markers) {
      const pos = new kakao.maps.LatLng(m.lat, m.lng)
      const el = document.createElement('button')
      el.className = 'pin' + (selected === m.entryId ? ' on' : '')
      el.style.background = m.color
      el.textContent = String(orderOf.get(m.entryId))
      el.onclick = () => setSelected(m.entryId)
      drawn.current.push(new kakao.maps.CustomOverlay({ map, position: pos, content: el, yAnchor: 0.5, zIndex: selected === m.entryId ? 10 : 1 }))
    }
  }

  /** 그려진 경로가 꽉 차게 보이도록 맞춘다 */
  const fit = () => {
    const map = mapRef.current
    const kakao = window.kakao
    if (!map || !kakao) return
    const points = [...model.lines.flatMap(l => l.points), ...model.markers.map((m): [number, number] => [m.lat, m.lng])]
    if (points.length === 0) return
    const bounds = new kakao.maps.LatLngBounds()
    for (const [la, ln] of points) bounds.extend(new kakao.maps.LatLng(la, ln))
    map.relayout()
    map.setBounds(bounds, 40, 40, 40, 40)
    if (map.getLevel() < CLOSEST_LEVEL) map.setLevel(CLOSEST_LEVEL)
  }
  const fitRef = useRef(fit)
  fitRef.current = fit

  useEffect(() => { draw() }, [model, selected, mapReady])
  // 금액만 고쳤을 때 사용자가 움직인 지도를 되돌리지 않도록, 위치가 바뀔 때만 맞춘다
  const shape = useMemo(() => JSON.stringify([model.markers.map(m => [m.lat, m.lng]), model.lines.map(l => l.points)]), [model])
  useEffect(() => { fit() }, [shape, mapReady])
  // 화면 폭이 바뀌면(폰 회전, 창 크기) 다시 맞춘다
  useEffect(() => {
    if (!mapEl.current || typeof ResizeObserver === 'undefined') return
    let width = mapEl.current.clientWidth
    const ro = new ResizeObserver(() => {
      const w = mapEl.current?.clientWidth ?? 0
      if (w && w !== width) { width = w; fitRef.current() }
    })
    ro.observe(mapEl.current)
    return () => ro.disconnect()
  }, [])

  const card = visible.find(e => e.id === selected)

  return (
    <div class="map-col">
      {days.length > 1 && (
        <div class="chips day-filter">
          <button type="button" class={day === null ? 'chip on' : 'chip'} onClick={() => setDay(null)}>전체</button>
          {days.map(d => (
            <button type="button" class={day === d ? 'chip on' : 'chip'} onClick={() => setDay(d)}>
              <span class="dot" style={{ background: dayColor(d) }} />{d}일차
            </button>
          ))}
        </div>
      )}
      {mapError ? <div class="map-box map-error">{mapError}</div> : (
        <div class="map-hold" ref={boxEl}>
          <div class="map-box" ref={mapEl} />
          {!active && <button type="button" class="map-lock" onClick={() => setActive(true)}><span>눌러서 지도 움직이기</span></button>}
        </div>
      )}
      {visible.some(e => e.move) && (
        <ul class="map-routes" aria-label="이동 경로">
          {visible.filter(e => e.move).map(e => (
            <li key={e.id}><span class="dot" style={{ background: dayColor(dayNumber(trip, e.at)) }} />{entryTitle(e)}</li>
          ))}
        </ul>
      )}
      {card && <div class="card map-card"><EntryCard key={card.id} trip={trip} entry={card} photoUrl={photoUrl} /></div>}
    </div>
  )
}
