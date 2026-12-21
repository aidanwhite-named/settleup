import { forbidden, guestPrefix, json, listGuests, MAX_SHARE_BYTES, sameOrigin, sha256, SHARE_ID, shareCard, validSnapshot, type GuestKV } from '../../../shared/http'

interface KV {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { metadata: unknown }): Promise<void>
  delete(key: string): Promise<void>
  list: GuestKV['list']
}
interface Ctx { request: Request; env: { SHARES: KV }; params: { id: string } }

/** 토큰 확인: 없으면 401, 저장된 해시와 다르면 403, 처음이면 'new' */
async function checkToken(ctx: Ctx): Promise<Response | 'ok' | 'new'> {
  if (!sameOrigin(ctx.request)) return forbidden()
  if (!SHARE_ID.test(ctx.params.id)) return json({ message: '잘못된 링크' }, 400)
  const token = ctx.request.headers.get('x-edit-token')
  if (!token) return json({ message: '편집 토큰이 필요합니다' }, 401)
  const stored = await ctx.env.SHARES.get(`tok:${ctx.params.id}`)
  if (stored === null) return 'new'
  return stored === (await sha256(token)) ? 'ok' : json({ message: '이 공유를 바꿀 권한이 없습니다' }, 403)
}

export async function onRequestPut(ctx: Ctx): Promise<Response> {
  const len = Number(ctx.request.headers.get('content-length') ?? 0)
  if (len > MAX_SHARE_BYTES) return json({ message: '공유 데이터가 너무 큽니다' }, 413)
  const check = await checkToken(ctx)
  if (check instanceof Response) return check
  const body = await ctx.request.text()
  if (body.length > MAX_SHARE_BYTES) return json({ message: '공유 데이터가 너무 큽니다' }, 413)
  let card
  try {
    const snap = JSON.parse(body)
    if (!validSnapshot(snap)) throw new Error()
    card = shareCard(snap.trip)
  } catch {
    return json({ message: '공유 데이터 형식이 잘못되었습니다' }, 400)
  }
  await ctx.env.SHARES.put(`snap:${ctx.params.id}`, body, { metadata: card })
  if (check === 'new') await ctx.env.SHARES.put(`tok:${ctx.params.id}`, await sha256(ctx.request.headers.get('x-edit-token')!))
  return json({ ok: true }, check === 'new' ? 201 : 200)
}

export async function onRequestDelete(ctx: Ctx): Promise<Response> {
  const check = await checkToken(ctx)
  if (check instanceof Response) return check
  await ctx.env.SHARES.delete(`snap:${ctx.params.id}`)
  await ctx.env.SHARES.delete(`tok:${ctx.params.id}`)
  for (const g of await listGuests(ctx.env.SHARES, ctx.params.id)) await ctx.env.SHARES.delete(guestPrefix(ctx.params.id) + g.id)
  return new Response(null, { status: 204 })
}
