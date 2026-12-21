export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}
export const SHARE_ID = /^[A-Za-z0-9-]{16,64}$/
export const MAX_SHARE_BYTES = 20 * 1024 * 1024
