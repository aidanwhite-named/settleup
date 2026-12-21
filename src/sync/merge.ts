type Obj = Record<string, unknown>

/** 칸 순서와 상관없이 같은 내용이면 같은 글이 되게 한다 */
export function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : x), 2) ?? ''
}
export const sameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b)

const keyOf = (x: unknown) => (typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as Obj).id === 'string' ? (x as Obj).id as string : null)
const isList = (v: unknown): v is unknown[] => Array.isArray(v) && v.every(x => keyOf(x) !== null)

/** 이름·사진처럼 id가 있는 목록: 양쪽에서 더하고 뺀 것을 모두 살린다 */
function mergeList(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const find = (list: unknown[], k: string) => list.find(x => keyOf(x) === k)
  const out: unknown[] = []
  for (const m of mine) {
    const k = keyOf(m)!
    const t = find(theirs, k)
    const b = find(base, k)
    if (t === undefined) { if (b === undefined || !sameValue(b, m)) out.push(m) } // 저쪽에서 지웠고 여기서 고치지 않았으면 뺀다
    else out.push(sameValue(m, b) ? t : m)
  }
  for (const t of theirs) {
    const k = keyOf(t)!
    if (find(mine, k) !== undefined) continue
    const b = find(base, k)
    if (b === undefined || !sameValue(b, t)) out.push(t)
  }
  return out
}

/** 두 기기에서 같은 기록을 따로 고쳤을 때 칸별로 합친다. 같은 칸을 서로 다르게 고쳤으면 이 기기의 값을 쓴다. */
export function mergeRecord<T extends object>(base: T | undefined, mine: T, theirs: T): T {
  const b = (base ?? {}) as Obj, m = mine as Obj, t = theirs as Obj
  const out: Obj = {}
  for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) {
    const v = sameValue(m[k], b[k]) ? t[k]
      : sameValue(t[k], b[k]) ? m[k]
      : isList(m[k]) && isList(t[k]) ? mergeList(isList(b[k]) ? b[k] : [], m[k], t[k])
      : m[k] ?? t[k]
    if (v !== undefined) out[k] = v
  }
  return out as T
}
