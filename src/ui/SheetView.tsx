import { useEffect, useRef, useState } from 'preact/hooks'
import { CATEGORIES, CATEGORY_ICON, CATEGORY_LABEL, compareEntries, hasCoords, tripMode, type Entry, type Place, type Trip } from '../model/types'
import { won } from '../model/validate'
import { entryShares } from '../settle/split'
import { applyCell, draftReady, newDraft, toggleMember, type SheetCol } from '../sheet/edit'
import { dayNumber } from '../map/layout'
import { searchPlaces } from '../map/kakao'
import { anchorFor, pickPlace } from '../map/locate'
import { settlementMatrix, type MatrixRow } from '../settle/matrix'
import { minimizeTransfers } from '../settle/settle'

const COL_NAME: Record<SheetCol, string> = {
  at: '일시', place: '장소', category: '분류', amount: '금액', payer: '낸 사람', personal: '개인', memo: '메모',
}
const TEXT_COLS: SheetCol[] = ['at', 'place', 'category', 'amount', 'payer', 'memo']
const SIMPLE_COLS: SheetCol[] = ['place', 'amount', 'payer']
const NEW = '__new'

// 장소를 비워 두면 분류 이름이 들어가므로 그런 이름은 찾지 않는다
const GENERIC = new Set<string>(Object.values(CATEGORY_LABEL))
const needsLocation = (e: Entry) => !e.move && !hasCoords(e.place) && !!e.place.name.trim() && !GENERIC.has(e.place.name.trim())
const locateKey = (e: Entry) => `${e.id}|${e.place.name}`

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
  /** Enter를 누르면 닫지 않고 다음 칸으로 간다(Tab이 없는 폰에서 새 줄 입력용) */
  enterMoves?: boolean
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
    if (ev.isComposing) return // 한글 조합 중의 Enter는 글자 확정이다
    if (ev.key === 'Enter') { ev.preventDefault(); commit(props.enterMoves ? 'next' : 'close') }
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
  // 표가 가로로 스크롤돼도 결과 목록이 잘리지 않도록 화면 기준으로 띄운다
  const placeResults = (el: HTMLUListElement | null) => {
    const box = ref.current?.getBoundingClientRect()
    if (!el || !box) return
    el.style.left = `${Math.max(8, Math.min(box.left, innerWidth - el.offsetWidth - 8))}px`
    const below = innerHeight - box.bottom
    el.style.top = below < el.offsetHeight + 8 && box.top > below ? `${Math.max(8, box.top - el.offsetHeight)}px` : `${box.bottom}px`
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
            <ul class="cell-results" ref={placeResults}>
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

const num = (n: number) => n.toLocaleString('ko-KR')
const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0')

function AddMember(props: { onAdd(name: string): void }) {
  const [name, setName] = useState<string | null>(null)
  const done = useRef(false)
  if (name === null) return <button type="button" onClick={() => { done.current = false; setName('') }}>+ 사람</button>
  const finish = () => {
    if (done.current) return
    done.current = true
    if (name.trim()) props.onAdd(name.trim())
    setName(null)
  }
  return (
    <input class="add-member-input" aria-label="새 일행 이름" placeholder="이름" value={name} ref={el => { el?.focus() }}
      onInput={ev => setName((ev.target as HTMLInputElement).value)}
      onBlur={finish}
      onKeyDown={ev => {
        if (ev.isComposing) return
        if (ev.key === 'Enter') { ev.preventDefault(); finish() }
        if (ev.key === 'Escape') { done.current = true; setName(null) }
      }} />
  )
}

/** 지출과 정산을 합친 한 표. 위는 지출 줄, 아래는 사람별 비용·낸 돈·차액과 보낼 돈. */
export function SheetView(props: {
  trip: Trip
  entries: Entry[]
  readOnly?: boolean
  onSave?(e: Entry): void
  onDetail?(e: Entry | null, kind: 'expense' | 'move'): void
  onAddMember?(name: string): void
  search?: (q: string) => Promise<Place[]>
}) {
  const { trip, readOnly } = props
  const simple = tripMode(trip) === 'simple'
  const cols = simple ? SIMPLE_COLS : TEXT_COLS
  const draftCategory = simple ? 'etc' : 'meal'
  // 저장한 줄은 저장소에서 다시 읽어 올 때까지 여기서 들고 있는다(빠른 연속 편집이 이전 값을 덮어쓰지 않게).
  const [local, setLocal] = useState<Map<string, Entry>>(new Map())
  useEffect(() => {
    setLocal(prev => {
      const next = new Map(prev)
      for (const e of props.entries) if (next.has(e.id) && same(next.get(e.id)!, e)) next.delete(e.id)
      return next.size === prev.size ? prev : next
    })
  }, [props.entries])
  const merged = props.entries.map(e => local.get(e.id) ?? e)
  for (const e of local.values()) if (!props.entries.some(x => x.id === e.id)) merged.push(e)
  const entries = merged.sort(compareEntries)
  const last = entries[entries.length - 1]
  const [draft, setDraft] = useState<Entry>(() => newDraft(trip, last, draftCategory))
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<{ rowId: string; col: string; msg: string } | null>(null)
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const search = props.search ?? searchPlaces

  // 새 줄은 금액을 넣기 전까지 초안. 윗줄이 바뀌면(저장 후) 날짜·낸 사람 기본값을 다시 맞춘다.
  const memberIds = trip.members.map(m => m.id).join(',')
  const knownMembers = useRef(memberIds)
  useEffect(() => {
    const before = knownMembers.current.split(',')
    knownMembers.current = memberIds
    setDraft(d => {
      if (d.amount === 0 && !d.place.name && !d.memo) return newDraft(trip, last, draftCategory)
      // 쓰던 초안은 두고, 그사이 추가된 일행만 넣는다
      return { ...d, participantIds: trip.members.map(m => m.id).filter(id => d.participantIds.includes(id) || !before.includes(id)) }
    })
  }, [last?.id, last?.at, last?.payerId, memberIds, draftCategory, trip.startDate])

  const rows = useRef(entries)
  rows.current = entries
  const save = (e: Entry) => {
    rows.current = rows.current.map(x => (x.id === e.id ? e : x))
    setLocal(prev => new Map(prev).set(e.id, e))
    props.onSave?.(e)
  }
  const saveRef = useRef(save)
  saveRef.current = save

  // 이름만 적은 장소는 위치를 찾아 채운다. 같은 이름은 한 번만 찾고, 찾는 동안 고친 내용은 그대로 둔다.
  const tried = useRef(new Set<string>())
  const locating = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const locateAll = async () => {
    if (locating.current) return
    locating.current = true
    try {
      while (alive.current) {
        const e = rows.current.find(x => needsLocation(x) && !tried.current.has(locateKey(x)))
        if (!e) break
        const key = locateKey(e)
        tried.current.add(key)
        const results = await search(e.place.name)
        const now = rows.current.find(x => x.id === e.id)
        if (!alive.current || !now || !needsLocation(now) || locateKey(now) !== key) continue
        const found = pickPlace(results, anchorFor(rows.current, e.id))
        if (found) saveRef.current({ ...now, place: { ...found, name: now.place.name } })
      }
    } catch {
      // 오프라인 등: 입력은 이미 저장됐고, 다음에 여행을 열 때 다시 찾는다
    } finally {
      locating.current = false
    }
  }
  useEffect(() => {
    if (readOnly) return
    for (const e of entries) if (hasCoords(e.place)) tried.current.delete(locateKey(e))
    locateAll()
  }, [props.entries, local])

  const nextCol = (col: SheetCol) => cols[(cols.indexOf(col) + 1) % cols.length]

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
      const finalEntry = { ...next, createdAt: Date.now(), place: { ...next.place, name: next.place.name.trim() || CATEGORY_LABEL[next.category] } }
      save(finalEntry)
      setDraft(newDraft(trip, finalEntry, draftCategory))
      setEditing(null)
    } else {
      setDraft(next)
      setEditing(move === 'next' ? { rowId: NEW, col: nextCol(col) } : null)
    }
    return true
  }

  const choosePlace = (rowId: string, p: Place) => {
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
        return <>{e.place.name}{hasCoords(e.place) && <span class="pin-mark" title={e.place.address ?? '위치 있음'}>📍</span>}{simple && e.personal && <span class="muted"> · 개인</span>}</>
      case 'category': return `${CATEGORY_ICON[e.category]} ${CATEGORY_LABEL[e.category]}`
      case 'amount': return e.amount ? num(e.amount) : ''
      case 'payer': return names.get(e.payerId) ?? '?'
      case 'personal': return e.personal ? '✓' : ''
      case 'memo': return e.memo
    }
  }

  const hasActions = !readOnly || (!!props.onDetail && entries.some(e => e.photoIds.length > 0))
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
              enterMoves={isDraft && col === 'place'}
              onCancel={() => setEditing(null)}
              onCommit={(raw, move) => (isDraft ? commitDraft(col, raw, move) : commitExisting(e, col, raw, move))}
              onPlace={p => choosePlace(rowId, p)}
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
        {!simple && td('at', 'c-at')}
        {td('place', 'c-place')}
        {!simple && td('category', 'c-cat')}
        {td('amount', 'num c-amount')}
        {td('payer', 'c-payer')}
        {trip.members.map(m => {
          const inRow = !isDraft && !e.personal && (e.participantIds.includes(m.id) || e.items.some(i => i.participantIds.includes(m.id)))
          const text = isDraft ? (e.participantIds.includes(m.id) ? '✓' : '·') : inRow ? num(shares[m.id] ?? 0) : e.personal ? '' : '·'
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
        {!simple && td('personal', 'c-personal')}
        {!simple && td('memo', 'c-memo')}
        {hasActions && (
          <td class="c-actions">
            {readOnly
              ? e.photoIds.length > 0 && <button type="button" class="ghost" aria-label={`${label} 사진`} onClick={() => props.onDetail?.(e, e.move ? 'move' : 'expense')}>📷</button>
              : !isDraft && <button type="button" class="ghost" aria-label={`${label} 상세`} title="상세(품목·사진·경로·삭제)" onClick={() => props.onDetail?.(e, e.move ? 'move' : 'expense')}>⋯</button>}
          </td>
        )}
      </tr>
    )
  }

  const m = settlementMatrix(trip.members, entries)
  const transfers = minimizeTransfers(m.rows)
  const rowOf = new Map(m.rows.map(r => [r.memberId, r]))
  const lead = simple ? 1 : 3
  const tail = (simple ? 0 : 2) + (hasActions ? 1 : 0)
  const totalRow = (label: string, pick: (r: MatrixRow) => number, cls = '') => {
    const isBalance = cls === 'balance'
    return (
      <tr class={cls}>
        <th scope="row" class="c-place" colSpan={lead}>{label}</th>
        <td class="num">{isBalance ? '' : num(pick(m.total))}</td>
        <td />
        {trip.members.map(p => {
          const v = pick(rowOf.get(p.id)!)
          if (isBalance) return <td class={'num' + (v > 0 ? ' plus' : v < 0 ? ' minus' : '')}>{signed(v)}</td>
          return <td class="num">{v ? num(v) : '-'}</td>
        })}
        {tail > 0 && <td colSpan={tail} />}
      </tr>
    )
  }

  let lastDay = ''
  return (
    <div class="sheet card">
      {error && <p class="sheet-error" role="alert">{error.msg}</p>}
      <div class="table-scroll">
        <table class={simple ? 'sheet-table simple' : 'sheet-table'}>
          <thead>
            <tr>
              {!simple && <th>일시</th>}
              <th class="c-place">장소</th>
              {!simple && <th>분류</th>}
              <th class="num">금액</th><th>낸 사람</th>
              {trip.members.map(p => <th class="num member">{p.name}</th>)}
              {!simple && <><th>개인</th><th>메모</th></>}
              {hasActions && <th class="c-actions" />}
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => {
              const date = e.at.slice(0, 10)
              const head = !simple && date !== lastDay
              lastDay = date
              const dayTotal = entries.filter(x => x.at.startsWith(date) && !x.personal).reduce((s, x) => s + x.amount, 0)
              return (
                <>
                  {head && (
                    <tr class="day-row">
                      <td colSpan={lead + 2 + trip.members.length + tail}>{dayNumber(trip, date)}일차 · {date} · {won(dayTotal)}</td>
                    </tr>
                  )}
                  {renderRow(e, `${i + 1}행`, false)}
                </>
              )
            })}
            {!readOnly && renderRow(draft, '새 줄', true)}
          </tbody>
          {entries.length > 0 && (
            <tfoot>
              {!simple && CATEGORIES.filter(c => m.total.byCategory[c] > 0).map(c =>
                totalRow(`${CATEGORY_ICON[c]} ${CATEGORY_LABEL[c]}`, r => r.byCategory[c], 'cat'))}
              {totalRow('비용', r => r.share, 'share')}
              {totalRow('낸 돈', r => r.paid)}
              {totalRow('차액', r => r.balance, 'balance')}
              {m.hasPersonal && totalRow('개인 비용', r => r.personal, 'cat')}
            </tfoot>
          )}
        </table>
      </div>
      {entries.length > 0 && (
        <div class="send">
          <strong>보낼 돈</strong>
          {transfers.length === 0
            ? <span class="muted">정산할 금액이 없습니다</span>
            : <ul class="transfers">{transfers.map(t => <li>{`${names.get(t.from) ?? '?'} → ${names.get(t.to) ?? '?'} ${won(t.amount)}`}</li>)}</ul>}
        </div>
      )}
      {!readOnly && (
        <div class="sheet-tools">
          {props.onAddMember && <AddMember onAdd={props.onAddMember} />}
          {!simple && <button type="button" onClick={() => props.onDetail?.(null, 'expense')}>+ 지출 상세</button>}
          <button type="button" onClick={() => props.onDetail?.(null, 'move')}>+ 이동 경로</button>
        </div>
      )}
    </div>
  )
}
