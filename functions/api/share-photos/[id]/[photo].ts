import { forbidden, guestPrefix, json, sameOrigin, sha256, SHARE_ID, type GuestKV, type GuestMeta } from '../../../../shared/http'

interface Ctx { request: Request; env: { SHARES: GuestKV }; params: { id: string; photo: string } }

const gone = () => json({ message: '없는 사진' }, 404)

async function find(ctx: Ctx) {
  const { id, photo } = ctx.params
  if (!SHARE_ID.test(id) || !SHARE_ID.test(photo)) return null
  const owner = await ctx.env.SHARES.get(`tok:${id}`)
  if (owner === null) return null
  const key = guestPrefix(id) + photo
  const { value, metadata } = await ctx.env.SHARES.getWithMetadata<GuestMeta>(key, 'arrayBuffer')
  return value && metadata ? { key, owner, value, by: metadata.by } : null
}

export async function onRequestGet(ctx: Ctx): Promise<Response> {
  const found = await find(ctx)
  if (!found) return gone()
  return new Response(found.value, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' } })
}

/** 올린 기기나 공유를 만든 사람만 지운다 */
export async function onRequestDelete(ctx: Ctx): Promise<Response> {
  if (!sameOrigin(ctx.request)) return forbidden()
  const found = await find(ctx)
  if (!found) return gone()
  const guest = ctx.request.headers.get('x-guest-token')
  const edit = ctx.request.headers.get('x-edit-token')
  const allowed = (guest && (await sha256(guest)) === found.by) || (edit && (await sha256(edit)) === found.owner)
  if (!allowed) return json({ message: '이 사진을 지울 권한이 없습니다' }, 403)
  await ctx.env.SHARES.delete(found.key)
  return new Response(null, { status: 204 })
}
