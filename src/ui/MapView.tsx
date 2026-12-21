import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { CATEGORY_ICON, type Entry, type Trip } from '../model/types'
import { won } from '../model/validate'
import { loadKakao } from '../map/kakao'
import { buildMapModel, dayColor, dayNumber } from '../map/layout'
import { getPhoto } from '../store/db'

async function dbPhotoUrl(id: string): Promise<string> {
  const b = await getPhoto(id)
  return b ? URL.createObjectURL(b) : ''
}

/** 이미지 data URL과 blob URL만 화면에 쓴다(공유 데이터에 섞인 javascript: 등 차단) */
export function safePhotoUrl(u: string): string {
  return /^data:image\/(jpeg|png|webp);base64,/.test(u) || u.startsWith('blob:') ? u : ''
}

function EntryCard(props: { trip: Trip; entry: Entry; photoUrl(id: string): Promise<string> }) {
  const { entry: e, trip } = props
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
        <strong>{CATEGORY_ICON[e.category]} {won(e.amount)}</strong>
        <span class="muted">{e.at.slice(5, 10).replace('-', '/')} {e.at.slice(11, 16)}</span>
      </div>
      {e.move?.distanceM !== undefined && (
        <small>
          🚗 {(e.move.distanceM / 1000).toFixed(1)}km
          {e.move.tollFare ? ` · 통행료 ${won(e.move.tollFare)}` : ''}
          {e.move.fuelCost ? ` · 유류비 ${won(e.move.fuelCost)}` : ''}
        </small>
      )}
      <small class="muted">
        {names.get(e.payerId)} 결제 · {e.personal ? '개인 비용' : e.participantIds.map(id => names.get(id) ?? '?').join(', ')}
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

export function MapView(props: { trip: Trip; entries: Entry[]; photoUrl?(id: string): Promise<string>; compact?: boolean }) {
  const { trip, entries } = props
  const photoUrl = props.photoUrl ?? dbPhotoUrl
  const [day, setDay] = useState<number | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [mapError, setMapError] = useState("")
  const [mapReady, setMapReady] = useState(false)
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const drawn = useRef<any[]>([])

  const visible = useMemo(
    () => (day === null ? entries : entries.filter(e => dayNumber(trip, e.at) === day)),
    [entries, day],
  )
  const model = useMemo(() => buildMapModel(trip, visible), [trip, visible])
  const fullModel = useMemo(() => buildMapModel(trip, entries), [trip, entries])
  const orderOf = new Map(fullModel.markers.map(m => [m.entryId, m.order]))
  const days = [...new Set(fullModel.timeline.map(t => t.day))].sort((a, b) => a - b)

  useEffect(() => {
    let alive = true
    loadKakao()
      .then(kakao => {
        if (!alive || !mapEl.current) return
        mapRef.current = new kakao.maps.Map(mapEl.current, { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 })
        // 지도 준비 후 최신 기록으로 다시 그리도록 상태로 알린다(여기서 draw()를 부르면 처음 렌더 때의 빈 목록으로 그림)
        setMapReady(true)
      })
      .catch(() => alive && setMapError('지도를 불러올 수 없어요(오프라인이거나 지도 키가 없어요). 기록 목록은 그대로 볼 수 있습니다.'))
    return () => { alive = false }
  }, [])

  const draw = () => {
    const map = mapRef.current
    const kakao = window.kakao
    if (!map || !kakao) return
    drawn.current.forEach(o => o.setMap(null))
    drawn.current = []
    const bounds = new kakao.maps.LatLngBounds()
    let any = false
    for (const l of model.lines) {
      const path = l.points.map(([la, ln]) => new kakao.maps.LatLng(la, ln))
      path.forEach((p: any) => bounds.extend(p))
      any = true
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
      bounds.extend(pos)
      any = true
      const el = document.createElement('button')
      el.className = 'pin' + (selected === m.entryId ? ' on' : '')
      el.style.background = m.color
      el.textContent = String(m.order)
      el.onclick = () => setSelected(m.entryId)
      drawn.current.push(new kakao.maps.CustomOverlay({ map, position: pos, content: el, yAnchor: 0.5, zIndex: selected === m.entryId ? 10 : 1 }))
    }
    if (any) map.setBounds(bounds, 40, 40, 40, 40)
  }

  useEffect(() => { draw() }, [model, selected, mapReady])

  const pick = (entryId: string) => {
    setSelected(selected === entryId ? null : entryId)
    const m = fullModel.markers.find(x => x.entryId === entryId)
    const e = entries.find(x => x.id === entryId)
    const kakao = window.kakao
    if (!mapRef.current || !kakao) return
    if (m) mapRef.current.panTo(new kakao.maps.LatLng(m.lat, m.lng))
    else if (e?.move?.to.lat !== undefined) mapRef.current.panTo(new kakao.maps.LatLng(e.move.to.lat, e.move.to.lng))
  }

  const byId = new Map(entries.map(e => [e.id, e]))
  let lastDay = 0

  return (
    <div class={props.compact ? 'map-layout compact' : 'map-layout'}>
      <div class="map-col">
        <div class="chips day-filter">
          <button type="button" class={day === null ? 'chip on' : 'chip'} onClick={() => setDay(null)}>전체</button>
          {days.map(d => (
            <button type="button" class={day === d ? 'chip on' : 'chip'} onClick={() => setDay(d)}>
              <span class="dot" style={{ background: dayColor(d) }} />{d}일차
            </button>
          ))}
        </div>
        {mapError ? <div class="map-box map-error">{mapError}</div> : <div class="map-box" ref={mapEl} />}
      </div>
      {!props.compact && <ol class="timeline">
        {model.timeline.map(t => {
          const e = byId.get(t.entryId)!
          const header = t.day !== lastDay ? <li class="day-head">{t.day}일차 · {t.at.slice(0, 10)}</li> : null
          lastDay = t.day
          const order = orderOf.get(t.entryId)
          return (
            <>
              {header}
              <li class={'tl-item' + (selected === t.entryId ? ' on' : '') + (t.isMove ? ' move' : '')}>
                <button type="button" class="tl-head" onClick={() => pick(t.entryId)}>
                  {t.isMove
                    ? <span class="tl-badge move" style={{ color: dayColor(t.day) }}>🚗</span>
                    : <span class="tl-badge" style={{ background: order ? dayColor(t.day) : '#adb5bd' }}>{order ?? '·'}</span>}
                  <span class="grow">
                    <strong>{t.title}</strong>
                    <small class="muted">{t.at.slice(11, 16)}{order ? '' : t.isMove ? '' : ' · 위치 없음'}</small>
                  </span>
                  <span class="amount">{won(t.amount)}</span>
                </button>
                {selected === t.entryId && <EntryCard trip={trip} entry={e} photoUrl={photoUrl} />}
              </li>
            </>
          )
        })}
        {model.timeline.length === 0 && <li class="muted">표시할 기록이 없어요</li>}
      </ol>}
    </div>
  )
}
