import { useEffect, useState } from 'preact/hooks'
import type { Entry, PhotoKind, TripPhoto } from '../model/types'
import { entryTitle } from '../map/layout'
import { PhotoError, photoFailText } from '../photo/add'
import { savePhotoFile } from '../photo/save'
import { dbPhotoUrl, safePhotoUrl } from './MapView'

interface Shot { id: string; title: string; own: boolean }
const SECTIONS: { kind: PhotoKind; title: string; hint: string }[] = [
  { kind: 'receipt', title: '영수증', hint: '영수증과 입장권을 모아 두세요' },
  { kind: 'trip', title: '여행 사진', hint: '그날 찍은 사진을 올려 두세요' },
]

/** 영수증과 여행 사진 모음. onAdd가 없으면 보기만 하고, 사진이 없는 묶음은 그리지 않는다. */
export function PhotoAlbum(props: {
  entries: Entry[]
  photos?: TripPhoto[]
  photoUrl?(id: string): Promise<string>
  /** 넣지 못한 사진의 수를 돌려준다 */
  onAdd?(kind: PhotoKind, files: FileList): Promise<number>
  onRemove?(id: string): void | Promise<void>
  /** 지울 수 있는 사진. 없으면 여행에 올린 사진 모두 */
  canRemove?(id: string): boolean
}) {
  const own = props.photos ?? []
  const shots: Record<PhotoKind, Shot[]> = {
    receipt: [
      ...props.entries.flatMap(e => e.photoIds.map(id => ({ id, title: entryTitle(e), own: false }))),
      ...own.filter(p => p.kind === 'receipt').map(p => ({ id: p.id, title: '', own: true })),
    ],
    trip: own.filter(p => p.kind === 'trip').map(p => ({ id: p.id, title: '', own: true })),
  }
  const all = [...shots.receipt, ...shots.trip]
  const photoUrl = props.photoUrl ?? dbPhotoUrl
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [big, setBig] = useState<string | null>(null)
  const [busy, setBusy] = useState<PhotoKind | null>(null)
  const [msg, setMsg] = useState('')
  const ids = all.map(p => p.id).join(',')
  useEffect(() => {
    let alive = true
    const made: string[] = []
    const release = () => made.forEach(u => u.startsWith('blob:') && URL.revokeObjectURL(u))
    Promise.all(all.map(async p => {
      const u = safePhotoUrl(await photoUrl(p.id).catch(() => ''))
      if (u) made.push(u)
      return [p.id, u] as const
    })).then(list => (alive ? setUrls(Object.fromEntries(list)) : release()))
    return () => { alive = false; release() }
  }, [ids])

  const add = async (kind: PhotoKind, input: HTMLInputElement) => {
    if (!input.files?.length || !props.onAdd) return
    setBusy(kind)
    setMsg('')
    try {
      const failed = await props.onAdd(kind, input.files)
      if (failed) setMsg(photoFailText(failed))
    } catch (e) {
      setMsg(e instanceof PhotoError ? e.message : '사진을 저장하지 못했어요')
    } finally {
      setBusy(null)
      input.value = '' // 같은 사진을 다시 골라도 알아차리게
    }
  }

  const remove = async (id: string) => {
    setBig(null)
    setMsg('')
    try { await props.onRemove!(id) }
    catch (e) { setMsg(e instanceof PhotoError ? e.message : '사진을 지우지 못했어요') }
  }

  const shown = SECTIONS.filter(s => props.onAdd || shots[s.kind].length > 0)
  if (shown.length === 0) return null
  const open = all.find(p => p.id === big)
  return (
    <section class="card album" aria-label="사진">
      {shown.map(s => (
        <div class="album-part" key={s.kind}>
          <div class="album-head">
            <h2>{s.title}</h2>
            {shots[s.kind].length > 0 && <span class="muted">{shots[s.kind].length}장</span>}
            {props.onAdd && (
              <label class="chip add-photo">
                {busy === s.kind ? '올리는 중…' : `+ ${s.title}`}
                <input type="file" accept="image/*" multiple aria-label={`${s.title} 올리기`} disabled={busy !== null} onChange={e => add(s.kind, e.currentTarget as HTMLInputElement)} />
              </label>
            )}
          </div>
          {shots[s.kind].length === 0 && <small class="muted">{s.hint}</small>}
          <div class={`receipt-list ${s.kind}`}>
            {shots[s.kind].map((p, i) => urls[p.id] && (
              <button type="button" key={p.id} class="receipt" aria-label={`${p.title || `${i + 1}번째`} ${s.title} 크게 보기`} onClick={() => setBig(p.id)}>
                <img src={urls[p.id]} alt="" />
                {p.title && <span>{p.title}</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
      {msg && <p class="warn" role="alert">{msg}</p>}
      {open && urls[open.id] && (
        <div class="lightbox" role="dialog" aria-label="사진" onClick={() => setBig(null)}>
          <img src={urls[open.id]} alt={open.title || '사진'} />
          <div class="lightbox-tools" onClick={e => e.stopPropagation()}>
            <button type="button" onClick={() => {
              savePhotoFile(urls[open.id], open.title || '여행 사진').catch(() => { setBig(null); setMsg('사진을 이 기기에 저장하지 못했어요') })
            }}>이 기기에 저장</button>
            {open.own && props.onRemove && (props.canRemove?.(open.id) ?? true) && <button type="button" class="remove" onClick={() => remove(open.id)}>이 사진 지우기</button>}
            <button type="button" onClick={() => setBig(null)}>닫기</button>
          </div>
        </div>
      )}
    </section>
  )
}
