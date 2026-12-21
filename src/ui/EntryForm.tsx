import type { ComponentProps } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { CATEGORIES, CATEGORY_LABEL, hasCoords, newId, type Category, type Entry, type Item, type Place, type Trip } from '../model/types'
import { parseAmount, readAmount, validateEntry, won } from '../model/validate'
import { searchPlaces } from '../map/kakao'
import { addPhotos, photoFailText } from '../photo/add'
import { useDraftStart, useKeepDraft } from './draft'
import { getPhoto } from '../store/db'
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
  /** 이동 경로처럼 한 줄로 이어 쓸 때 앞에 붙는 짧은 이름 */
  tag?: string
  onRemove?(): void
  /** 끌어서 순서를 바꾸는 손잡이. 있으면 tag가 손잡이가 된다 */
  grip?: ComponentProps<'button'>
  dragging?: boolean
}) {
  const [results, setResults] = useState<Place[]>([])
  const [msg, setMsg] = useState('')
  // 이름을 고치거나 순서가 바뀌면 앞서 찾은 결과는 이 칸의 것이 아니다
  useEffect(() => { setResults([]); setMsg('') }, [props.value])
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
    <div class={props.tag ? (props.dragging ? 'stop dragging' : 'stop') : 'field'}>
      {!props.tag && <span class="label">{props.label}</span>}
      <div class="place-line">
        {props.tag && (props.grip
          ? <button type="button" class="stop-tag grip" aria-label={`${props.label} 순서 바꾸기`} title="끌어서 순서 바꾸기" {...props.grip}>
              {props.tag}
              <svg viewBox="0 0 8 14" width="8" height="14" fill="currentColor" aria-hidden="true">{[2, 7, 12].map(y => <><circle cx="1.6" cy={y} r="1.2" /><circle cx="6.4" cy={y} r="1.2" /></>)}</svg>
            </button>
          : <span class="stop-tag">{props.tag}</span>)}
        <div class="place-input">
          <input
            aria-label={props.label}
            placeholder="장소 이름"
            value={props.value.name}
            onInput={e => props.onChange({ name: (e.target as HTMLInputElement).value })}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.isComposing) return
              e.preventDefault() // 양식이 저장되며 창이 닫히지 않게, 엔터는 위치 검색으로 쓴다
              if (props.value.name.trim()) run()
            }}
          />
          <button type="button" class="ghost" aria-label={`${props.label} 검색`} title="위치 검색" onClick={run} disabled={!props.value.name.trim()}>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.8 12.8 17 17" /></svg>
          </button>
        </div>
        {props.onRemove && <button type="button" class="ghost remove-stop" aria-label={`${props.label} 빼기`} title="빼기" onClick={props.onRemove}>✕</button>}
      </div>
      {hasCoords(props.value) && <small class="muted place-note">{props.value.address || '위치 지정됨'}</small>}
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
  const [msg, setMsg] = useState('')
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
    const { ids, failed } = await addPhotos(files)
    setMsg(failed ? photoFailText(failed) : '')
    props.onChange([...props.value, ...ids])
  }
  return (
    <div class="field">
      <label class="chip add-photo">
        + 영수증 사진
        <input type="file" accept="image/*" multiple onChange={e => add((e.target as HTMLInputElement).files)} />
      </label>
      {msg && <small class="warn" role="alert">{msg}</small>}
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
  /** 쓰던 내용을 보관할 이름. 없으면 보관하지 않는다 */
  draft?: string
  /** 쓰던 내용을 버리고 처음 상태로 다시 연다 */
  onReset?(): void
  /** 간단 모드: 일시·분류·개인·메모 칸을 숨긴다 */
  simple?: boolean
  /** 새 기록의 기본 일시 */
  at?: string
  search?: (q: string) => Promise<Place[]>
}) {
  const { trip, initial } = props
  const allIds = trip.members.map(m => m.id)
  const { init, start, restored } = useDraftStart(props.draft, {
    at: initial?.at ?? props.at ?? defaultAt(trip),
    place: initial?.place ?? { name: '' } as Place,
    category: (initial?.category ?? (props.simple ? 'etc' : 'meal')) as Category,
    amountText: initial?.amount ? String(initial.amount) : '',
    payerId: initial?.payerId ?? allIds[0] ?? '',
    // 개인 비용으로 저장된 지출은 participantIds가 [낸 사람]뿐이라, 개인 해제 시 전원으로 돌아가도록 전원으로 시작
    participantIds: initial && !initial.personal ? initial.participantIds : allIds,
    personal: initial?.personal ?? false,
    memo: initial?.memo ?? '',
    photoIds: initial?.photoIds ?? [],
    items: (initial?.items ?? []).map(i => ({ ...i, amountText: String(i.amount) })) as DraftItem[],
  })
  // 쓰는 사이 설정에서 지운 사람은 빼고 이어 쓴다
  const present = (ids: string[]) => restored ? ids.filter(id => allIds.includes(id)) : ids
  const [at, setAt] = useState(start.at)
  const [place, setPlace] = useState(start.place)
  const [category, setCategory] = useState(start.category)
  const [amountText, setAmountText] = useState(start.amountText)
  const [payerId, setPayerId] = useState(restored && !allIds.includes(start.payerId) ? allIds[0] ?? '' : start.payerId)
  const [participantIds, setParticipantIds] = useState(() => present(start.participantIds))
  const [personal, setPersonal] = useState(start.personal)
  const [memo, setMemo] = useState(start.memo)
  const [photoIds, setPhotoIds] = useState(start.photoIds)
  const [items, setItems] = useState(() => start.items.map(i => ({ ...i, participantIds: present(i.participantIds) })))
  const [showItems, setShowItems] = useState(start.items.length > 0)
  const dirty = useKeepDraft(props.draft, init, { at, place, category, amountText, payerId, participantIds, personal, memo, photoIds, items })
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
      participantIds: personal ? [payerId].filter(Boolean) : participantIds,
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
      {restored && dirty && <small class="muted">저장하지 않은 내용을 이어서 쓰고 있어요</small>}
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
      <div class="pair">
        <label class="field">
          금액
          <input class="money" inputMode="numeric" value={amountText} onInput={e => setAmountText((e.target as HTMLInputElement).value)} placeholder="0" />
        </label>
        <PayerSelect trip={trip} value={payerId} onChange={setPayerId} />
      </div>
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
      <div class="row end form-foot">
        {props.onDelete && <button type="button" class="danger" onClick={() => { if (confirm('이 기록을 삭제할까요?')) props.onDelete!() }}>삭제</button>}
        {dirty && props.onReset && <button type="button" class="ghost" onClick={props.onReset}>{initial ? '되돌리기' : '비우기'}</button>}
        <button type="button" onClick={props.onCancel}>{props.draft ? '닫기' : '취소'}</button>
        <button type="submit" class="primary">저장</button>
      </div>
    </form>
  )
}
