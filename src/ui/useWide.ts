import { useEffect, useState } from 'preact/hooks'

export const WIDE_QUERY = '(min-width: 1024px)'

/** 넓은 화면(PC)이면 true. 창 크기가 바뀌면 다시 그린다. */
export function useWide(): boolean {
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(WIDE_QUERY) : null
  const [wide, setWide] = useState(mq?.matches ?? false)
  useEffect(() => {
    if (!mq) return
    const on = () => setWide(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return wide
}
