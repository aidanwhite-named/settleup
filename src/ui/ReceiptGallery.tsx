import { useEffect, useState } from 'preact/hooks'
import type { Entry } from '../model/types'
import { entryTitle } from '../map/layout'
import { dbPhotoUrl, safePhotoUrl } from './MapView'

/** 첨부한 영수증·입장권 사진 모음. 사진이 없으면 아무것도 그리지 않는다. */
export function ReceiptGallery(props: { entries: Entry[]; photoUrl?(id: string): Promise<string> }) {
  const photos = props.entries.flatMap(e => e.photoIds.map(id => ({ id, title: entryTitle(e) })))
  const photoUrl = props.photoUrl ?? dbPhotoUrl
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [big, setBig] = useState<string | null>(null)
  const ids = photos.map(p => p.id).join(',')
  useEffect(() => {
    let alive = true
    const made: string[] = []
    const release = () => made.forEach(u => u.startsWith('blob:') && URL.revokeObjectURL(u))
    Promise.all(photos.map(async p => {
      const u = safePhotoUrl(await photoUrl(p.id).catch(() => ''))
      if (u) made.push(u)
      return [p.id, u] as const
    })).then(list => (alive ? setUrls(Object.fromEntries(list)) : release()))
    return () => { alive = false; release() }
  }, [ids])

  if (photos.length === 0) return null
  return (
    <section class="card receipts" aria-label="영수증">
      <h2>영수증</h2>
      <div class="receipt-list">
        {photos.map(p => urls[p.id] && (
          <button type="button" key={p.id} class="receipt" aria-label={`${p.title} 영수증 크게 보기`} onClick={() => setBig(p.id)}>
            <img src={urls[p.id]} alt={`${p.title} 영수증`} />
            <span>{p.title}</span>
          </button>
        ))}
      </div>
      {big && urls[big] && (
        <div class="lightbox" role="dialog" aria-label="사진" onClick={() => setBig(null)}>
          <img src={urls[big]} alt="영수증·입장권 사진" />
        </div>
      )}
    </section>
  )
}
