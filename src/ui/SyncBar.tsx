import { useEffect, useState } from 'preact/hooks'
import { connect, disconnect, localRepo, syncNow, syncStatus, watchSync } from '../sync/auto'

const clock = (iso?: string) => iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : ''

/** 깃허브 비공개 저장소와 맞춘 상태. full이면 연결하고 끊는 것까지 한다. */
export function SyncBar(props: { full?: boolean }) {
  const [s, setS] = useState(syncStatus())
  const [ready, setReady] = useState('')
  const [open, setOpen] = useState(false)
  const [repo, setRepo] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { setS(syncStatus()); return watchSync(setS) }, [])
  useEffect(() => { if (props.full) localRepo().then(setReady) }, [])

  const join = async (name: string, token = '') => {
    setBusy(true)
    setMsg('')
    try { await connect(name, token); setOpen(false); setKey('') }
    catch (e) { setMsg((e as Error).message) }
    finally { setBusy(false) }
  }

  if (s.phase !== 'off') {
    return (
      <div class="notice sync">
        <span>
          {s.error ? <span class="warn" role="alert">{s.error}</span>
            : s.phase === 'busy' ? '깃허브와 맞추는 중…' : `깃허브에 저장됨${s.at ? ` · ${clock(s.at)}` : ''}`}
          {props.full && <small class="muted">{s.repo}</small>}
        </span>
        {props.full && <button type="button" class="ghost" onClick={() => {
          if (confirm('이 기기에서 깃허브 연결을 끊을까요?\n여행 기록은 이 기기와 깃허브에 그대로 남아요.')) disconnect()
        }}>연결 끊기</button>}
        <button type="button" disabled={s.phase === 'busy'} onClick={() => syncNow()}>지금 맞추기</button>
      </div>
    )
  }
  if (!props.full) return null
  return (
    <section class="card sync-card">
      <h2>폰과 PC에서 함께 보기</h2>
      <p class="muted">여행 기록과 사진을 나만 보는 깃허브 저장소에 올려 두 기기를 똑같이 맞춰요.</p>
      {ready && !open
        ? <div class="row"><button type="button" class="primary" disabled={busy} onClick={() => join(ready)}>{busy ? '올리는 중…' : '깃허브에 올리기'}</button><small class="muted">{ready}</small></div>
        : !open && <button type="button" onClick={() => setOpen(true)}>깃허브 연결</button>}
      {open && (
        <form class="form" autocomplete="off" onSubmit={e => { e.preventDefault(); join(repo, key) }}>
          <label class="field">저장소<input value={repo} placeholder="이름/settleup-data" autocapitalize="none" autocorrect="off" spellcheck={false} onInput={e => setRepo((e.target as HTMLInputElement).value)} /></label>
          <label class="field">깃허브 키<input type="password" value={key} autocomplete="off" onInput={e => setKey((e.target as HTMLInputElement).value)} /></label>
          <small class="muted">키는 이 기기에만 저장돼요. <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">깃허브에서 키 만들기</a>: 저장소는 그 저장소 하나만, 권한은 Contents를 Read and write로 고르세요.</small>
          <div class="row end">
            <button type="button" onClick={() => setOpen(false)}>닫기</button>
            <button type="submit" class="primary" disabled={busy || !repo.trim() || !key.trim()}>{busy ? '연결하는 중…' : '연결'}</button>
          </div>
        </form>
      )}
      {msg && <p class="warn" role="alert">{msg}</p>}
    </section>
  )
}
