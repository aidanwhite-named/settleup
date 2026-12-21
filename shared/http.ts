export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}
export const SHARE_ID = /^[A-Za-z0-9-]{16,64}$/
export const MAX_SHARE_BYTES = 20 * 1024 * 1024
export const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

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
