import { useState } from 'preact/hooks'
import type { Trip } from '../model/types'
import { publishShare, shareUrl, unpublishShare } from '../share/client'
import { pullGuestPhotos } from '../share/guest'
import { getTrip } from '../store/db'

export function ShareBar(props: { trip: Trip; onChange(): void }) {
  const { trip } = props
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setMsg('')
    try {
      await fn()
      setMsg(done)
      props.onChange()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  // 공유를 지우면 받은 사진도 서버에서 사라지므로 먼저 모두 가져온다
  const stop = async () => {
    await pullGuestPhotos(trip.id)
    await unpublishShare((await getTrip(trip.id)) ?? trip)
  }
  const copy = async (url: string) => {
    try {
      if (navigator.share) await navigator.share({ title: trip.name, url })
      else { await navigator.clipboard.writeText(url); setMsg('링크를 복사했어요') }
    } catch { /* 사용자가 취소 */ }
  }

  return (
    <div class="share-bar">
      {trip.share ? (
        <>
          <button type="button" onClick={() => copy(shareUrl(trip.share!.id))}>🔗 링크 보내기</button>
          <button type="button" disabled={busy} onClick={() => run(() => publishShare(trip), '공유 내용을 최신으로 바꿨어요')}>최신 내용 반영</button>
          <button type="button" disabled={busy} class="ghost" onClick={() => {
            if (confirm('공유 링크를 지울까요? 받은 사람도 더 이상 볼 수 없어요.')) run(stop, '공유를 중지했어요')
          }}>공유 중지</button>
          <small class="muted">링크를 받은 사람은 영수증과 사진을 올릴 수 있어요</small>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => run(() => publishShare(trip), '공유 링크를 만들었어요. "링크 보내기"를 누르세요')}>🔗 공유 링크 만들기</button>
      )}
      {busy && <small class="muted">처리 중…</small>}
      {msg && <small class="muted">{msg}</small>}
    </div>
  )
}
