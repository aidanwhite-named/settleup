import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { CATEGORIES, CATEGORY_ICON, CATEGORY_LABEL, compareEntries, hasCoords, tripMode, type Entry, type Place, type Trip } from '../model/types'
import { won } from '../model/validate'
import { entryShares } from '../settle/split'
import { applyCell, draftReady, newDraft, toggleMember, type SheetCol } from '../sheet/edit'
import { dayNumber, entryTitle } from '../map/layout'
import { searchPlaces } from '../map/kakao'
import { anchorFor, pickPlace } from '../map/locate'
import { settlementMatrix, type MatrixRow } from '../settle/matrix'
import { minimizeTransfers } from '../settle/settle'
import { useColWidths } from './useColWidths'

const COL_NAME: Record<SheetCol, string> = {
  at: '일시', place: '장소', category: '분류', amount: '금액', personal: '개인', memo: '메모',
}
const TEXT_COLS: SheetCol[] = ['at', 'place', 'category', 'amount', 'memo']
const SIMPLE_COLS: SheetCol[] = ['place', 'amount']
const NEW = '__new'

/** 편집을 끝낸 뒤 갈 곳: 닫기 / 다음 칸 / 그 줄의 금액 칸 */
type Move = 'close' | 'next' | 'amount'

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
    case 'personal': return String(e.personal)
    case 'memo': return e.memo
  }
}

const same = (a: Entry, b: Entry) => JSON.stringify(a) === JSON.stringify(b)

function Editor(props: {
  col: SheetCol
  initial: string
  invalid: boolean
  /** true면 이 편집기는 끝난 것(닫히거나 다음 칸으로 감). 이후 blur는 무시한다. */
  onCommit(raw: string, move: Move): boolean
  onCancel(): void
  /** Enter를 눌렀을 때 갈 곳 */
  onEnter: Move
  onPlace?(p: Place): void
  search: (q: string) => Promise<Place[]>
}) {
  const { col } = props
  const [value, setValue] = useState(props.initial)
  const [results, setResults] = useState<Place[] | null>(null)
  const [msg, setMsg] = useState('')
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null)
  const done = useRef(false)
  useEffect(() => { ref.current?.focus(); ref.current?.select?.() }, [])

  const commit = (move: Move) => {
    if (done.current) return
    if (props.onCommit(value, move)) done.current = true
  }
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.isComposing) return // 한글 조합 중의 Enter는 글자 확정이다
    if (ev.key === 'Enter') { ev.preventDefault(); commit(props.onEnter) }
    else if (ev.key === 'Tab') { ev.preventDefault(); commit('next') }
    else if (ev.key === 'Escape') { ev.preventDefault(); done.current = true; props.onCancel() }
  }
  const common = {
    ref,
    'aria-label': `${COL_NAME[col]} 입력`,
    class: props.invalid ? 'cell-input invalid' : 'cell-input',
    onKeyDown,
    // 새 줄의 장소를 쓰고 바로 금액 칸을 누르면, 저장된 줄의 금액 칸으로 이어 준다
    onBlur: (ev: FocusEvent) => commit((ev.relatedTarget as HTMLElement | null)?.closest?.('.draft .c-amount') ? 'amount' : 'close'),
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
  return (
    <div class="cell-editor">
      <input
        {...common}
        type={(col === 'at' ? 'datetime-local' : 'text') as any}
        inputMode={col === 'amount' ? 'numeric' : undefined}
        value={value}
        onInput={ev => setValue((ev.target as HTMLInputElement).value)}
      />
      {col === 'place' && value.trim() && (
        <ul class={results?.length ? 'cell-results' : 'cell-results short'} ref={placeResults}>
          <li>
            <button type="button" class="cell-search" aria-label="장소 검색" onMouseDown={keepFocus} onClick={async () => {
              setMsg('')
              try {
                const r = await props.search(value.trim())
                setResults(r)
                if (!r.length) setMsg('검색 결과가 없어요')
              } catch {
                setMsg('장소 검색을 할 수 없어요(오프라인?)')
              }
            }}>🔍 위치 검색</button>
          </li>
          {msg && <li class="muted">{msg}</li>}
          {results?.map(p => (
            <li>
              <button type="button" onMouseDown={keepFocus} onClick={() => { done.current = true; props.onPlace?.(p) }}>
                {p.name} <span class="muted">{p.address}</span>
              </button>
            </li>
          ))}
        </ul>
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
  onDelete?(e: Entry): void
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
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  useEffect(() => {
    setLocal(prev => {
      const next = new Map(prev)
      for (const e of props.entries) if (next.has(e.id) && same(next.get(e.id)!, e)) next.delete(e.id)
      return next.size === prev.size ? prev : next
    })
  }, [props.entries])
  const merged = props.entries.filter(e => !removed.has(e.id)).map(e => local.get(e.id) ?? e)
  for (const e of local.values()) if (!removed.has(e.id) && !props.entries.some(x => x.id === e.id)) merged.push(e)
  const entries = merged.sort(compareEntries)
  const last = entries[entries.length - 1]
  const [draftBase, setDraft] = useState<Entry>(() => newDraft(trip, last, draftCategory))
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<{ rowId: string; col: string; msg: string } | null>(null)
  // 낸 사람은 표 위에서 고르고, 고르기 전에는 마지막 지출과 같은 사람
  const [chosenPayer, setPayer] = useState<string | null>(null)
  const payer = [chosenPayer, last?.payerId].find(id => trip.members.some(p => p.id === id)) ?? trip.members[0]?.id ?? ''
  const draft: Entry = { ...draftBase, payerId: payer, participantIds: draftBase.personal ? [payer] : draftBase.participantIds }
  const names = new Map(trip.members.map(m => [m.id, m.name]))
  const search = props.search ?? searchPlaces

  // 새 줄은 장소나 금액을 넣기 전까지 초안. 윗줄이 바뀌면(저장 후) 날짜 기본값을 다시 맞춘다.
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
  }, [last?.id, last?.at, memberIds, draftCategory, trip.startDate])

  const rows = useRef(entries)
  rows.current = entries
  const save = (e: Entry) => {
    rows.current = rows.current.map(x => (x.id === e.id ? e : x))
    setLocal(prev => new Map(prev).set(e.id, e))
    props.onSave?.(e)
  }
  const remove = (e: Entry) => {
    if (!confirm(`'${entryTitle(e)}' 항목을 삭제할까요?`)) return
    rows.current = rows.current.filter(x => x.id !== e.id)
    setRemoved(prev => new Set(prev).add(e.id))
    setError(null)
    props.onDelete?.(e)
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

  const goTo = (rowId: string, col: SheetCol, move: Move) =>
    setEditing(move === 'close' ? null : { rowId, col: move === 'amount' ? 'amount' : nextCol(col) })
  /** 오류를 보여 준다. 다른 곳을 눌러 나가는 중이면 편집은 닫는다. */
  const fail = (rowId: string, col: SheetCol, msg: string, move: Move) => {
    setError({ rowId, col, msg })
    if (move === 'close') setEditing(null)
    return move === 'close'
  }

  const commitExisting = (e: Entry, col: SheetCol, raw: string, move: Move): boolean => {
    if (col === 'place' && !raw.trim()) {
      // 이름을 비우면 지우려는 것으로 본다. 취소하면 원래 이름이 남는다.
      setEditing(null)
      remove(e)
      return true
    }
    const r = applyCell(e, col, raw, trip)
    if (r.errors.length) return fail(e.id, col, r.errors[0], move)
    setError(null)
    if (!same(r.entry, e)) save(r.entry)
    goTo(e.id, col, move)
    return true
  }

  /** 초안을 지출로 저장하고 새 초안을 준비한다 */
  const addRow = (e: Entry): Entry => {
    const added = { ...e, createdAt: Date.now(), place: { ...e.place, name: e.place.name.trim() || CATEGORY_LABEL[e.category] } }
    save(added)
    setDraft(newDraft(trip, added, draftCategory))
    return added
  }

  const commitDraft = (col: SheetCol, raw: string, move: Move): boolean => {
    if (raw.trim() === rawValue(draft, col).trim()) {
      goTo(NEW, col, move)
      return true
    }
    const r = applyCell(draft, col, raw, trip)
    if (r.errors.length) return fail(NEW, col, r.errors[0], move)
    setError(null)
    if (draftReady(r.entry, trip)) goTo(addRow(r.entry).id, col, col === 'amount' ? 'close' : move)
    else {
      setDraft(r.entry)
      goTo(NEW, col, move)
    }
    return true
  }

  const choosePlace = (rowId: string, p: Place) => {
    if (rowId === NEW) return goTo(addRow({ ...draft, place: p }).id, 'place', 'amount')
    setEditing(null)
    const e = entries.find(x => x.id === rowId)
    if (e) save({ ...e, place: p })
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
      case 'personal': return e.personal ? '✓' : ''
      case 'memo': return e.memo
    }
  }

  const colIds = [
    ...(simple ? ['place', 'amount'] : ['at', 'place', 'category', 'amount']),
    ...trip.members.map(p => `m:${p.id}`),
    ...(simple ? [] : ['personal', 'memo']),
    ...(readOnly ? [] : ['actions']),
  ]
  const widths = useColWidths(colIds)
  const showPayer = trip.members.length > 1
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
            {/* 원래 내용을 자리에 남겨 줄 높이가 변하지 않게 하고, 입력칸은 그 위에 덮는다 */}
            <span class="cell hidden" aria-hidden="true">{content}</span>
            <Editor
              key={rowId + col}
              col={col}
              initial={rawValue(e, col)}
              invalid={invalid}
              search={search}
              onEnter={isDraft && col === 'place' ? 'amount' : 'close'}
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
      <tr key={rowId} class={isDraft ? 'draft' : e.personal ? 'personal' : ''}>
        {!simple && td('at', 'c-at')}
        {td('place', 'c-place')}
        {!simple && td('category', 'c-cat')}
        {td('amount', 'num c-amount')}
        {trip.members.map(m => {
          const inRow = !isDraft && !e.personal && (e.participantIds.includes(m.id) || e.items.some(i => i.participantIds.includes(m.id)))
          const paid = showPayer && e.payerId === m.id && <span class="paid-mark" title="낸 사람">낸</span>
          const text = isDraft ? (e.participantIds.includes(m.id) ? '✓' : '·') : inRow ? (e.amount ? num(shares[m.id] ?? 0) : '✓') : e.personal ? '' : '·'
          const invalid = error?.rowId === rowId && error.col === m.id
          if (readOnly) return <td class={'num member' + (inRow ? ' on' : '')}>{paid}{text}</td>
          return (
            <td class={'num member' + (inRow || (isDraft && e.participantIds.includes(m.id)) ? ' on' : '') + (invalid ? ' invalid' : '')}>
              <button type="button" class="cell" aria-label={`${label} ${m.name}`} onClick={() => {
                if (isDraft) {
                  const r = toggleMember(draft, m.id, trip)
                  if (r.errors.length) setError({ rowId: NEW, col: m.id, msg: r.errors[0] })
                  else { setError(null); setDraft(r.entry) }
                } else clickMember(e, m.id)
              }}>{paid}{text}</button>
            </td>
          )
        })}
        {!simple && td('personal', 'c-personal')}
        {!simple && td('memo', 'c-memo')}
        {!readOnly && (
          <td class="c-actions">
            {!isDraft && (
              <>
                <button type="button" class="ghost" aria-label={`${label} 상세`} title="상세(낸 사람·품목·사진·경로)" onClick={() => props.onDetail?.(e, e.move ? 'move' : 'expense')}>⋯</button>
                <button type="button" class="ghost del" aria-label={`${label} 삭제`} title="삭제" onClick={() => remove(e)}>✕</button>
              </>
            )}
          </td>
        )}
      </tr>
    )
  }

  const m = settlementMatrix(trip.members, entries)
  const transfers = minimizeTransfers(m.rows)
  const rowOf = new Map(m.rows.map(r => [r.memberId, r]))
  const lead = simple ? 1 : 3
  const tail = (simple ? 0 : 2) + (readOnly ? 0 : 1)
  const totalRow = (label: string, pick: (r: MatrixRow) => number, cls = '') => {
    const isBalance = cls === 'balance'
    return (
      <tr class={cls}>
        <th scope="row" class="c-place" colSpan={lead}>{label}</th>
        <td class="num">{isBalance ? '' : num(pick(m.total))}</td>
        {trip.members.map(p => {
          const v = pick(rowOf.get(p.id)!)
          if (isBalance) return <td class={'num' + (v > 0 ? ' plus' : v < 0 ? ' minus' : '')}>{signed(v)}</td>
          return <td class="num">{v ? num(v) : '-'}</td>
        })}
        {tail > 0 && <td colSpan={tail} />}
      </tr>
    )
  }

  const th = (col: string, label: string, cls = '') => (
    <th key={col} class={cls} data-col={col}>
      {label}
      {col !== 'actions' && <span class="col-resize" aria-hidden="true" title="끌어서 너비 조절 · 두 번 누르면 처음대로" {...widths.handle(col)} />}
    </th>
  )

  let lastDay = ''
  return (
    <div class="sheet card">
      {!readOnly && showPayer && (
        <div class="payer-bar" role="group" aria-label="낸 사람">
          <span>낸 사람</span>
          {trip.members.map(p => (
            <button type="button" class={payer === p.id ? 'chip on' : 'chip'} aria-pressed={payer === p.id} onClick={() => setPayer(p.id)}>{p.name}</button>
          ))}
        </div>
      )}
      <div class="table-scroll">
        <table class={simple ? 'sheet-table simple' : 'sheet-table'}
          style={{ minWidth: `${widths.total}px`, ...(readOnly && widths.fixed ? { width: `${widths.total}px` } : {}) }}>
          <colgroup>
            {colIds.map(c => <col key={c} style={{ width: widths.colWidth(c) === undefined ? 'auto' : `${widths.colWidth(c)}px` }} />)}
          </colgroup>
          <thead>
            <tr>
              {!simple && th('at', '일시')}
              {th('place', '장소', 'c-place')}
              {!simple && th('category', '분류')}
              {th('amount', '금액', 'num')}
              {trip.members.map(p => th(`m:${p.id}`, p.name, 'num member'))}
              {!simple && th('personal', '개인')}
              {!simple && th('memo', '메모')}
              {!readOnly && th('actions', '')}
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => {
              const date = e.at.slice(0, 10)
              const head = !simple && date !== lastDay
              lastDay = date
              const dayTotal = entries.filter(x => x.at.startsWith(date) && !x.personal).reduce((s, x) => s + x.amount, 0)
              return (
                <Fragment key={e.id}>
                  {head && (
                    <tr class="day-row">
                      <td colSpan={lead + 1 + trip.members.length + tail}>{dayNumber(trip, date)}일차 · {date} · {won(dayTotal)}</td>
                    </tr>
                  )}
                  {renderRow(e, `${i + 1}행`, false)}
                </Fragment>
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
      {error && <p class="sheet-error" role="alert">{error.msg}</p>}
      {readOnly && showPayer && entries.length > 0 && <small class="muted payer-note"><span class="paid-mark">낸</span> 표시가 돈을 낸 사람이에요</small>}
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
