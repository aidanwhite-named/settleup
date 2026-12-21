import { useRef, useState } from 'preact/hooks'

const KEY = 'settleup:colWidths'
const MIN = 40

const WIDE: Record<string, number> = { at: 118, place: 140, category: 88, amount: 84, member: 80, personal: 44, memo: 120, actions: 64 }
const NARROW: Record<string, number> = { at: 104, place: 92, category: 78, amount: 80, member: 78, personal: 40, memo: 90, actions: 50 }

type Widths = Record<string, number>

function load(): Widths {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return Object.fromEntries(Object.entries(v).filter(([, w]) => typeof w === 'number' && w >= MIN)) as Widths
  } catch { return {} }
}
function store(w: Widths) {
  try { localStorage.setItem(KEY, JSON.stringify(w)) } catch { /* 저장 못 해도 이번 화면에는 적용된다 */ }
}

/**
 * 표의 칸 너비. 기본은 장소 칸이 남는 폭을 차지하고, 한 번이라도 끌면 모든 칸이 그때의 너비로 고정된다
 * (그래야 끄는 경계가 손가락을 따라온다). 남는 폭은 맨 끝의 버튼 칸이 받는다.
 */
export function useColWidths(cols: string[]) {
  const [widths, setWidths] = useState<Widths>(load)
  const latest = useRef(widths)
  const drag = useRef<{ col: string; x: number; from: number } | null>(null)
  const set = (w: Widths) => { latest.current = w; setWidths(w) }

  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 480px)').matches
  const base = (c: string) => (narrow ? NARROW : WIDE)[c.startsWith('m:') ? 'member' : c]
  const fixed = widths.place !== undefined
  const widthOf = (c: string) => widths[c] ?? base(c)

  return {
    fixed,
    total: cols.reduce((s, c) => s + widthOf(c), 0),
    /** <col>에 줄 너비. undefined면 남는 폭을 차지한다. */
    colWidth: (c: string) => (c === (fixed ? 'actions' : 'place') ? undefined : widthOf(c)),
    handle: (col: string) => ({
      onPointerDown: (ev: PointerEvent) => {
        ev.preventDefault()
        const el = ev.currentTarget as HTMLElement
        el.setPointerCapture?.(ev.pointerId)
        const now: Widths = { ...latest.current }
        el.closest('tr')!.querySelectorAll<HTMLElement>('th[data-col]').forEach(th => {
          if (th.dataset.col !== 'actions') now[th.dataset.col!] = Math.max(MIN, th.offsetWidth)
        })
        drag.current = { col, x: ev.clientX, from: now[col] }
        set(now)
      },
      onPointerMove: (ev: PointerEvent) => {
        const d = drag.current
        if (d) set({ ...latest.current, [d.col]: Math.max(MIN, Math.round(d.from + ev.clientX - d.x)) })
      },
      onPointerUp: () => { if (drag.current) { drag.current = null; store(latest.current) } },
      onPointerCancel: () => { if (drag.current) { drag.current = null; store(latest.current) } },
      // 두 번 누르면 처음 너비로
      onDblClick: () => { set({}); store({}) },
    }),
  }
}
