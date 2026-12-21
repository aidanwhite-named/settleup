import { useEffect, useRef, useState } from 'preact/hooks'
import { CATEGORIES, CATEGORY_ICON, CATEGORY_LABEL, hasCoords, type Entry, type Place, type Trip } from '../model/types'
import { won } from '../model/validate'
import { entryShares } from '../settle/split'
import { applyCell, draftReady, newDraft, toggleMember, type SheetCol } from '../sheet/edit'
import { dayNumber } from '../map/layout'
import { searchPlaces } from '../map/kakao'

const COL_NAME: Record<SheetCol, string> = {
  at: '일시', place: '장소', category: '분류', amount: '금액', payer: '낸 사람', personal: '개인', memo: '메모',
}
const TEXT_COLS: SheetCol[] = ['at', 'place', 'category', 'amount', 'payer', 'memo']
const NEW = '__new'

type Editing = { rowId: string; col: SheetCol } | null

function rawValue(e: Entry, col: SheetCol): string {
  switch (col) {
    case 'at': return e.at
    case 'place': return e.place.name
    case 'category': return e.category
    case 'amount': return e.amount ? String(e.amount) : ''
    case 'payer': return e.payerId
    case 'personal': return String(e.personal)
    case 'memo': return e.memo
  }
}

const same = (a: Entry, b: Entry) => JSON.stringify(a) === JSON.stringify(b)

function Editor(props: {
  trip: Trip
  col: SheetCol
  initial: string
  invalid: boolean
  /** true면 이 편집기는 끝난 것(닫히거나 다음 칸으로 감). 이후 blur는 무시한다. */
  onCommit(raw: string, move: 'stay' | 'next' | 'close'): boolean
  onCancel(): void
  onPlace?(p: Place): void
  search: (q: string) => Promise<Place[]>
}) {
  const { col, trip } = props
  const [value, setValue] = useState(props.initial)
  const [results, setResults] = useState<Place[] | null>(null)
  const [msg, setMsg] = useState('')
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null)
  const done = useRef(false)
  useEffect(() => { ref.current?.focus(); ref.current?.select?.() }, [])

  const commit = (move: 'stay' | 'next' | 'close') => {
    if (done.current) return
    if (props.onCommit(value, move)) done.current = true
  }
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter') { ev.preventDefault(); commit('close') }
    else if (ev.key === 'Tab') { ev.preventDefault(); commit('next') }
    else if (ev.key === 'Escape') { ev.preventDefault(); done.current = true; props.onCancel() }
  }
  const common = {
    ref,
    'aria-label': `${COL_NAME[col]} 입력`,
    class: props.invalid ? 'cell-input invalid' : 'cell-input',
    onKeyDown,
    onBlur: () => commit('close'),
  }
  const keepFocus = (ev: MouseEvent) => ev.preventDefault()

  if (col === 'category') {
    return (
      <select {...common} value={value} onChange={ev => { const v = (ev.target as HTMLSelectElement).value; setValue(v); done.current = true; props.onCommit(v, 'close') }}>
        {CATEGORIES.map(c => <option value={c}>{CATEGORY_LABEL[c]}</option>)}
      </select>
    )
  }
  if (col === 'payer') {
    return (
      <select {...common} value={value} onChange={ev => { const v = (ev.target as HTMLSelectElement).value; setValue(v); done.current = true; props.onCommit(v, 'close') }}>
        {trip.members.map(m => <option value={m.id}>{m.name}</option>)}
      </select>
    )
  }
  return (
    <div class="cell-editor">
      <input
        {...common}
        type={(col === 'at' ? 'datetime-local' : 'text') as any}
        inputMode={col === 'amount' ? 'numeric' : undefined}
        value={value}
        onInput={ev => setValue((ev.target as HTMLInputElement).value)}
      />
      {col === 'place' && (
        <>
          <button type="button" class="cell-search" aria-label="장소 검색" onMouseDown={keepFocus} disabled={!value.trim()} onClick={async () => {
            setMsg('')
            try {
              const r = await props.search(value.trim())
              setResults(r)
              if (!r.length) setMsg('검색 결과가 없어요')
            } catch {
              setMsg('장소 검색을 할 수 없어요(오프라인?)')
            }
          }}>🔍</button>
          {(results?.length || msg) ? (
            <ul class="cell-results">
              {msg && <li class="muted">{msg}</li>}
              {results?.map(p => (
                <li>
                  <button type="button" onMouseDown={keepFocus} onClick={() => { done.current = true; props.onPlace?.(p) }}>
                    {p.name} <span class="muted">{p.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  )
}

export function SheetView(props: {
  trip: Trip
  entries: Entry[]
  readOnly?: boolean
  onSave?(e: Entry): void
  onDelete?(e: Entry): void
  onDetail?(e: Entry | null, kind: 'expense' | 'move'): void
  search?: (q: string) => Promise<Place[]>
}) {
  const { trip, readOnly } = props
  // 저장한 줄은 저장소에서 다시 읽어 올 때까지 여기서 들고 있는다(빠른 연속 편집이 이전 값을 덮어쓰지 않게).
  const [local, setLocal] = useState<Map<string, Entry>>(new Map())
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  useEffect(() => {
    setLocal(prev => {
      const next = new Map(prev)
      for (const e of props.entries) if (next.has(e.id) && same(next.get(e.id)!, e)) next.delete(e.id)
      return next.size === prev.size ? prev : next
    })
    setRemoved(prev => {
      const ids = new Set(props.entries.map(e => e.id))
      const next = new Set([...prev].filter(id => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [props.entries])
  const merged = props.entries.filter(e => !removed.has(e.id)).map(e => local.get(e.id) ?? e)
  for (const e of local.values()) if (!props.entries.some(x => x.id === e.id) && !removed.has(e.id)) merged.push(e)
  const entries = merged.sort((a, b) => a.at.localeCompare(b.at))
  const last = entries[entries.length - 1]
  const [draft, setDraft] = useState<Entry>(() => newDraft(trip, last))
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<{ rowId: string; col: string; msg: string } | null>(null)
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const search = props.search ?? searchPlaces

  // 새 줄은 금액을 넣기 전까지 초안. 윗줄이 바뀌면(저장 후) 날짜·낸 사람 기본값을 다시 맞춘다.
  useEffect(() => {
    setDraft(d => (d.amount === 0 && !d.place.name && !d.memo ? newDraft(trip, last) : d))
  }, [last?.id, last?.at, last?.payerId])

  const save = (e: Entry) => {
    setLocal(prev => new Map(prev).set(e.id, e))
    props.onSave?.(e)
  }
  const nextCol = (col: SheetCol) => TEXT_COLS[(TEXT_COLS.indexOf(col) + 1) % TEXT_COLS.length]

  const commitExisting = (e: Entry, col: SheetCol, raw: string, move: 'stay' | 'next' | 'close'): boolean => {
    const r = applyCell(e, col, raw, trip)
    if (r.errors.length) {
      setError({ rowId: e.id, col, msg: r.errors[0] })
      if (move === 'close') setEditing(null)
      return move === 'close'
    }
    setError(null)
    if (!same(r.entry, e)) save(r.entry)
    setEditing(move === 'next' ? { rowId: e.id, col: nextCol(col) } : null)
    return true
  }

  const commitDraft = (col: SheetCol, raw: string, move: 'stay' | 'next' | 'close'): boolean => {
    if (col !== 'amount' && raw.trim() === rawValue(draft, col).trim()) {
      setEditing(move === 'next' ? { rowId: NEW, col: nextCol(col) } : null)
      return true
    }
    const r = applyCell(draft, col, raw, trip)
    const fieldErr = col === 'amount' ? (r.entry.amount ? '' : '금액을 올바르게 입력하세요') : r.errors.find(x => !x.startsWith('금액')) ?? ''
    if (fieldErr) {
      setError({ rowId: NEW, col, msg: fieldErr })
      if (move === 'close') setEditing(null)
      return move === 'close'
    }
    setError(null)
    const next = r.entry
    if (draftReady(next, trip)) {
      const finalEntry = { ...next, place: { ...next.place, name: next.place.name.trim() || CATEGORY_LABEL[next.category] } }
      save(finalEntry)
      setDraft(newDraft(trip, finalEntry))
      setEditing(null)
    } else {
      setDraft(next)
      setEditing(move === 'next' ? { rowId: NEW, col: nextCol(col) } : null)
    }
    return true
  }

  const pickPlace = (rowId: string, p: Place) => {
    setEditing(null)
    if (rowId === NEW) setDraft({ ...draft, place: p })
    else {
      const e = entries.find(x => x.id === rowId)
      if (e) save({ ...e, place: p })
    }
  }

  const clickMember = (e: Entry, memberId: string) => {
    const r = toggleMember(e, memberId, trip)
    if (r.needsDetail) return props.onDetail?.(e, e.move ? 'move' : 'expense')
    if (r.errors.length) return setError({ rowId: e.id, col: memberId, msg: r.errors[0] })
    setError(null)
    if (r.entry !== e) save(r.entry)
  }

  const display = (e: Entry, col: SheetCol, isDraft: boolean) => {
    switch (col) {
      case 'at': return `${e.at.slice(5, 10).replace('-', '/')} ${e.at.slice(11, 16)}`
      case 'place':
        if (e.move) return `🚗 ${e.move.from.name || '?'} → ${e.move.to.name || '?'}`
        if (isDraft && !e.place.name) return ''
        return <>{e.place.name}{hasCoords(e.place) && <span class="pin-mark" title="위치 있음">📍</span>}</>
      case 'category': return `${CATEGORY_ICON[e.category]} ${CATEGORY_LABEL[e.category]}`
      case 'amount': return e.amount ? won(e.amount) : ''
      case 'payer': return names.get(e.payerId) ?? '?'
      case 'personal': return e.personal ? '✓' : ''
      case 'memo': return e.memo
    }
  }

  const renderRow = (e: Entry, label: string, isDraft: boolean) => {
    const rowId = isDraft ? NEW : e.id
    const shares = isDraft ? {} : entryShares(e)
    const td = (col: SheetCol, cls = '') => {
      const isEditing = editing?.rowId === rowId && editing.col === col
      const invalid = error?.rowId === rowId && error.col === col
      const content = display(e, col, isDraft)
      if (readOnly) return <td class={cls}>{content}</td>
      if (isEditing) {
        return (
          <td class={cls + ' editing'}>
            <Editor
              trip={trip}
              col={col}
              initial={rawValue(e, col)}
              invalid={invalid}
              search={search}
              onCancel={() => setEditing(null)}
              onCommit={(raw, move) => (isDraft ? commitDraft(col, raw, move) : commitExisting(e, col, raw, move))}
              onPlace={p => pickPlace(rowId, p)}
            />
          </td>
        )
      }
      const onClick = () => {
        if (col === 'personal') {
          if (isDraft) return setDraft(applyCell(draft, 'personal', String(!draft.personal), trip).entry)
          return commitExisting(e, 'personal', String(!e.personal), 'close')
        }
        if (col === 'place' && e.move) return props.onDetail?.(e, 'move')
        setEditing({ rowId, col })
      }
      return (
        <td class={cls + (invalid ? ' invalid' : '')}>
          <button type="button" class="cell" aria-label={`${label} ${COL_NAME[col]}`} onClick={onClick}>{content}</button>
        </td>
      )
    }
    return (
      <tr class={isDraft ? 'draft' : e.personal ? 'personal' : ''}>
        <td class="rownum">{isDraft ? '+' : label.replace('행', '')}</td>
        {td('at', 'c-at')}
        {td('place', 'c-place')}
        {td('category', 'c-cat')}
        {td('amount', 'num c-amount')}
        {td('payer', 'c-payer')}
        {trip.members.map(m => {
          const inRow = !isDraft && !e.personal && (e.participantIds.includes(m.id) || e.items.some(i => i.participantIds.includes(m.id)))
          const text = isDraft ? (e.participantIds.includes(m.id) ? '✓' : '·') : inRow ? won(shares[m.id] ?? 0) : e.personal ? '' : '·'
          const invalid = error?.rowId === rowId && error.col === m.id
          if (readOnly) return <td class="num member">{text}</td>
          return (
            <td class={'num member' + (inRow || (isDraft && e.participantIds.includes(m.id)) ? ' on' : '') + (invalid ? ' invalid' : '')}>
              <button type="button" class="cell" aria-label={`${label} ${m.name}`} onClick={() => {
                if (isDraft) {
                  const r = toggleMember(draft, m.id, trip)
                  if (r.errors.length) setError({ rowId: NEW, col: m.id, msg: r.errors[0] })
                  else { setError(null); setDraft(r.entry) }
                } else clickMember(e, m.id)
              }}>{text}</button>
            </td>
          )
        })}
        {td('personal', 'c-personal')}
        {td('memo', 'c-memo')}
        {!readOnly && (
          <td class="c-actions">
            {!isDraft && (
              <>
                <button type="button" class="ghost" aria-label={`${label} 상세`} title="상세(품목·사진·경로)" onClick={() => props.onDetail?.(e, e.move ? 'move' : 'expense')}>⋯</button>
                <button type="button" class="ghost" aria-label={`${label} 삭제`} title="삭제" onClick={() => { if (confirm('이 지출을 삭제할까요?')) { setRemoved(prev => new Set(prev).add(e.id)); props.onDelete?.(e) } }}>🗑</button>
              </>
            )}
          </td>
        )}
      </tr>
    )
  }

  let lastDay = ''
  return (
    <div class="sheet card">
      {!readOnly && (
        <div class="sheet-tools">
          <button type="button" onClick={() => props.onDetail?.(null, 'expense')}>+ 지출 (상세 입력)</button>
          <button type="button" onClick={() => props.onDetail?.(null, 'move')}>+ 이동 (경로 계산)</button>
          <small class="muted">칸을 눌러 바로 입력 · Enter 저장 · Tab 다음 칸 · Esc 취소</small>
        </div>
      )}
      {error && <p class="sheet-error" role="alert">{error.msg}</p>}
      <div class="table-scroll">
        <table class="sheet-table">
          <thead>
            <tr>
              <th class="rownum">#</th>
              <th>일시</th><th>장소</th><th>분류</th><th class="num">금액</th><th>낸 사람</th>
              {trip.members.map(m => <th class="num member">{m.name}</th>)}
              <th>개인</th><th>메모</th>
              {!readOnly && <th />}
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => {
              const date = e.at.slice(0, 10)
              const head = date !== lastDay
              lastDay = date
              const dayTotal = entries.filter(x => x.at.startsWith(date) && !x.personal).reduce((s, x) => s + x.amount, 0)
              return (
                <>
                  {head && (
                    <tr class="day-row">
                      <td colSpan={9 + trip.members.length}>{dayNumber(trip, date)}일차 · {date} · {won(dayTotal)}</td>
                    </tr>
                  )}
                  {renderRow(e, `${i + 1}행`, false)}
                </>
              )
            })}
            {!readOnly && renderRow(draft, '새 줄', true)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
