import { useLayoutEffect, useState } from 'preact/hooks'

const PREFIX = 'settleup.draft.'

export const draftKey = (tripId: string, kind: 'expense' | 'move', entryId?: string) => `${PREFIX}${tripId}.${kind}.${entryId ?? 'new'}`

function read(key: string | undefined): Record<string, unknown> {
  if (!key) return {}
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}

export const hasDraft = (key: string) => Object.keys(read(key)).length > 0

export function clearDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* 저장소를 못 쓰면 남은 것도 없다 */ }
}

/** 지운 여행의 쓰다 만 글도 함께 지운다 */
export function clearTripDrafts(tripId: string) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(`${PREFIX}${tripId}.`)) localStorage.removeItem(k)
  } catch { /* 위와 같음 */ }
}

/** 입력 창을 열 때의 값: 처음 값 위에 쓰다 만 글을 얹는다. */
export function useDraftStart<T extends object>(key: string | undefined, init: T): { init: T; start: T; restored: boolean } {
  return useState(() => {
    const kept = read(key)
    return { init, start: { ...init, ...kept } as T, restored: Object.keys(kept).length > 0 }
  })[0]
}

/**
 * 쓰는 동안 바뀐 칸만 보관한다. 손대지 않은 칸은 남기지 않아, 그 사이 설정에서 바꾼 날짜나 사람이 그대로 반영된다.
 * always는 다른 칸이 바뀌었을 때만 함께 남긴다. 바뀐 칸이 있으면 true.
 */
export function useKeepDraft<T extends object>(key: string | undefined, init: T, now: T, always: Partial<T> = {}): boolean {
  const changed = Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(init[k as keyof T])))
  const dirty = Object.keys(changed).length > 0
  const text = dirty ? JSON.stringify({ ...changed, ...always }) : ''
  useLayoutEffect(() => {
    if (!key) return
    if (!text) return clearDraft(key)
    try { localStorage.setItem(key, text) } catch { /* 보관하지 못해도 입력과 저장은 된다 */ }
  }, [key, text])
  return dirty
}
