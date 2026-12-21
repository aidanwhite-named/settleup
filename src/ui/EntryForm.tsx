import { useEffect, useState } from 'preact/hooks'
import { CATEGORIES, CATEGORY_LABEL, hasCoords, newId, type Category, type Entry, type Item, type Place, type Trip } from '../model/types'
import { parseAmount, readAmount, validateEntry, won } from '../model/validate'
import { searchPlaces } from '../map/kakao'
import { resizeImage } from '../photo/resize'
import { getPhoto, savePhoto } from '../store/db'
import { ParticipantChecks, PayerSelect } from './PeoplePicker'

interface DraftItem { id: string; name: string; amountText: string; participantIds: string[] }

export function defaultAt(trip: Trip): string {
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  return today.slice(0, 10) >= trip.startDate && today.slice(0, 10) <= trip.endDate ? today : `${trip.startDate}T12:00`
}

export function PlaceSearch(props: {
  label: string
  value: Place
  onChange(p: Place): void
  search: (q: string) => Promise<Place[]>
}) {
  const [results, setResults] = useState<Place[]>([])
  const [msg, setMsg] = useState('')
  const run = async () => {
    setMsg('')
    setResults([])
    try {
      const r = await props.search(props.value.name)
      setResults(r)
      if (r.length === 0) setMsg('검색 결과가 없어요. 이름만 입력해도 저장됩니다')
    } catch {
      setMsg('장소 검색을 할 수 없어요. 이름만 입력해도 저장됩니다')
    }
  }
  return (
    <div class="field">
      <div class="row">
        <label class="grow">
          {props.label}
          <input
            value={props.value.name}
            onInput={e => props.onChange({ name: (e.target as HTMLInputElement).value })}
          />
        </label>
        <button type="button" aria-label={`${props.label} 검색`} onClick={run} disabled={!props.value.name.trim()}>
          🔍
        </button>
      </div>
      {hasCoords(props.value) && <small class="muted">📍 {props.value.address ?? '위치 지정됨'}</small>}
      {msg && <small class="warn">{msg}</small>}
      {results.length > 0 && (
        <ul class="results">
          {results.map(p => (
            <li>
              <button type="button" onClick={() => { props.onChange(p); setResults([]) }}>
                {p.name} · <span class="muted">{p.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function PhotoField(props: { value: string[]; onChange(ids: string[]): void }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    let alive = true
    const made: string[] = []
    ;(async () => {
      const next: Record<string, string> = {}
      for (const id of props.value) {
        const b = await getPhoto(id).catch(() => undefined)
        if (b) { next[id] = URL.createObjectURL(b); made.push(next[id]) }
      }
      if (alive) setUrls(next)
    })()
    return () => { alive = false; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [props.value.join(',')])
  const add = async (files: FileList | null) => {
    if (!files) return
    const ids = [...props.value]
    for (const f of Array.from(files)) ids.push(await savePhoto(await resizeImage(f, 1600)))
    props.onChange(ids)
  }
  return (
    <div class="field">
      <label>
        사진(영수증·입장권)
        <input type="file" accept="image/*" multiple onChange={e => add((e.target as HTMLInputElement).files)} />
      </label>
      <div class="thumbs">
        {props.value.map(id => (
          <span class="thumb">
            {urls[id] && <img src={urls[id]} alt="첨부 사진" />}
            <button type="button" aria-label="사진 빼기" onClick={() => props.onChange(props.value.filter(x => x !== id))}>×</button>
          </span>
        ))}
      </div>
    </div>
  )
}

export function EntryForm(props: {
  trip: Trip
  initial?: Entry
  onSave(e: Entry): void
  onCancel(): void
  onDelete?(): void
  /** 간단 모드: 일시·분류·개인·메모 칸을 숨긴다 */
  simple?: boolean
  /** 새 기록의 기본 일시 */
  at?: string
  search?: (q: string) => Promise<Place[]>
}) {
  const { trip, initial } = props
  const allIds = trip.members.map(m => m.id)
  const [at, setAt] = useState(initial?.at ?? props.at ?? defaultAt(trip))
  const [place, setPlace] = useState<Place>(initial?.place ?? { name: '' })
  const [category, setCategory] = useState<Category>(initial?.category ?? (props.simple ? 'etc' : 'meal'))
  const [amountText, setAmountText] = useState(initial?.amount ? String(initial.amount) : '')
  const [payerId, setPayerId] = useState(initial?.payerId ?? allIds[0] ?? '')
  // 개인 비용으로 저장된 지출은 participantIds가 [낸 사람]뿐이라, 개인 해제 시 전원으로 돌아가도록 전원으로 시작
  const [participantIds, setParticipantIds] = useState(initial && !initial.personal ? initial.participantIds : allIds)
  const [personal, setPersonal] = useState(initial?.personal ?? false)
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [photoIds, setPhotoIds] = useState(initial?.photoIds ?? [])
  const [items, setItems] = useState<DraftItem[]>(
    (initial?.items ?? []).map(i => ({ ...i, amountText: String(i.amount) })),
  )
  const [showItems, setShowItems] = useState((initial?.items.length ?? 0) > 0)
  const [errors, setErrors] = useState<string[]>([])

  const amount = parseAmount(amountText) ?? 0
  const itemsSum = items.reduce((s, i) => s + (parseAmount(i.amountText) ?? 0), 0)
  const setItem = (idx: number, patch: Partial<DraftItem>) => setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)))

  const save = (ev: Event) => {
    ev.preventDefault()
    const finalItems: Item[] = items.map(i => ({
      id: i.id,
      name: i.name.trim() || '품목',
      amount: parseAmount(i.amountText) ?? 0,
      participantIds: i.participantIds,
    }))
    const name = place.name.trim() || CATEGORY_LABEL[category]
    const entry: Entry = {
      id: initial?.id ?? newId(),
      tripId: trip.id,
      at,
      place: { ...place, name },
      category,
      amount,
      payerId,
      participantIds: personal ? [payerId] : participantIds,
      personal,
      memo,
      photoIds,
      createdAt: initial ? initial.createdAt : Date.now(),
      items: personal ? [] : finalItems,
      ...(initial?.move ? { move: initial.move } : {}),
    }
    const errs = validateEntry(entry, trip)
    if (readAmount(amountText) === null) errs.unshift('금액은 숫자로 입력하세요')
    setErrors(errs)
    if (errs.length === 0) props.onSave(entry)
  }

  return (
    <form class="card form" onSubmit={save}>
      <h2>{initial ? '지출 수정' : '지출 추가'}</h2>
      {!props.simple && <label class="field">
        일시
        <input type="datetime-local" value={at} onInput={e => setAt((e.target as HTMLInputElement).value)} />
      </label>}
      <PlaceSearch label="장소" value={place} onChange={setPlace} search={props.search ?? searchPlaces} />
      {!props.simple && <div class="field">
        <span>분류</span>
        <div class="chips">
          {CATEGORIES.map(c => (
            <label class="chip">
              <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
              {CATEGORY_LABEL[c]}
            </label>
          ))}
        </div>
      </div>}
      <label class="field">
        금액
        <input inputMode="numeric" value={amountText} onInput={e => setAmountText((e.target as HTMLInputElement).value)} placeholder="0" />
      </label>
      <PayerSelect trip={trip} value={payerId} onChange={setPayerId} />
      {(!props.simple || personal) && <label class="chip">
        <input type="checkbox" checked={personal} onChange={() => setPersonal(!personal)} />
        개인 비용 (정산에서 제외)
      </label>}
      {!personal && <ParticipantChecks trip={trip} value={participantIds} onChange={setParticipantIds} />}
      {!personal && (
        <div class="field">
          <button type="button" class="link" onClick={() => setShowItems(!showItems)}>품목 나누기</button>
          {showItems && (
            <div class="items">
              {items.map((it, i) => (
                <div class="item">
                  <input aria-label={`품목명 ${i + 1}`} placeholder="품목" value={it.name} onInput={e => setItem(i, { name: (e.target as HTMLInputElement).value })} />
                  <input aria-label={`품목 금액 ${i + 1}`} inputMode="numeric" placeholder="금액" value={it.amountText} onInput={e => setItem(i, { amountText: (e.target as HTMLInputElement).value })} />
                  <ParticipantChecks compact trip={trip} value={it.participantIds} onChange={v => setItem(i, { participantIds: v })} />
                  <button type="button" aria-label={`품목 ${i + 1} 삭제`} onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
              <button type="button" onClick={() => setItems([...items, { id: newId(), name: '', amountText: '', participantIds }])}>품목 추가</button>
              <small class="muted">공통 잔액 {won(Math.max(0, amount - itemsSum))} — 함께한 사람 모두가 나눔</small>
            </div>
          )}
        </div>
      )}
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
