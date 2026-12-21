export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}
export const SHARE_ID = /^[A-Za-z0-9-]{16,64}$/
export const MAX_SHARE_BYTES = 20 * 1024 * 1024
export const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** 링크 미리보기에 보일 이름과 날짜. 알아볼 수 없으면 null */
export interface ShareCard { name: string; startDate: string; endDate: string }
export function shareCard(t: any): ShareCard | null {
  const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  if (typeof t?.name !== 'string' || !t.name.trim() || !day(t.startDate) || !day(t.endDate)) return null
  return { name: t.name.trim().slice(0, 80), startDate: t.startDate, endDate: t.endDate }
}

/** 공유 화면에서 받은 사진 */
export const MAX_GUEST_BYTES = 3 * 1024 * 1024
export const MAX_GUEST_PHOTOS = 100
export interface GuestMeta { kind: 'receipt' | 'trip'; by: string; at: number }
export interface GuestKV {
  get(key: string): Promise<string | null>
  getWithMetadata<M>(key: string, type: 'arrayBuffer'): Promise<{ value: ArrayBuffer | null; metadata: M | null }>
  put(key: string, value: ArrayBuffer, options: { metadata: GuestMeta }): Promise<void>
  delete(key: string): Promise<void>
  list(options: { prefix: string }): Promise<{ keys: { name: string; metadata?: unknown }[] }>
}
export const guestPrefix = (shareId: string) => `guest:${shareId}:`
/** 100장까지만 받으므로 한 번(1,000개)에 모두 나온다 */
export async function listGuests(kv: Pick<GuestKV, 'list'>, shareId: string): Promise<(GuestMeta & { id: string })[]> {
  const prefix = guestPrefix(shareId)
  return (await kv.list({ prefix })).keys.map(k => ({ ...(k.metadata as GuestMeta), id: k.name.slice(prefix.length) }))
}

/** 같은 사이트에서 온 요청만 허용(다른 사이트가 길찾기 쿼터·KV를 쓰지 못하게). Origin, 없으면 Referer로 판단. */
export function sameOrigin(req: Request): boolean {
  const host = new URL(req.url).host
  const from = req.headers.get('origin') ?? req.headers.get('referer')
  if (!from) return false
  try {
    return new URL(from).host === host
  } catch {
    return false
  }
}
export const forbidden = () => json({ message: '이 앱에서만 사용할 수 있습니다' }, 403)

/** 공유 스냅샷 형태 검사: trip.members·entries 배열, 사진은 이미지 data URL만 */
export function validSnapshot(s: any): boolean {
  if (!s || s.version !== 1) return false
  if (!s.trip || typeof s.trip !== 'object' || !Array.isArray(s.trip.members)) return false
  if (!Array.isArray(s.entries)) return false
  if (!s.photos || typeof s.photos !== 'object') return false
  return Object.values(s.photos).every(v => typeof v === 'string' && PHOTO_DATA_URL.test(v))
}
