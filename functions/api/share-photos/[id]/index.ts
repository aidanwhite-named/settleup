import { forbidden, guestPrefix, json, listGuests, MAX_GUEST_BYTES, MAX_GUEST_PHOTOS, sameOrigin, sha256, SHARE_ID, type GuestKV } from '../../../../shared/http'

interface Ctx { request: Request; env: { SHARES: GuestKV }; params: { id: string } }

const gone = () => json({ message: '없는 링크' }, 404)
const shared = async (ctx: Ctx) => SHARE_ID.test(ctx.params.id) && (await ctx.env.SHARES.get(`tok:${ctx.params.id}`)) !== null

/** 공유 화면에서 받은 사진 목록. mine은 묻는 기기에서 올린 사진인지. */
export async function onRequestGet(ctx: Ctx): Promise<Response> {
  if (!(await shared(ctx))) return gone()
  const token = ctx.request.headers.get('x-guest-token')
  const me = token ? await sha256(token) : ''
  const list = await listGuests(ctx.env.SHARES, ctx.params.id)
  const res = json(list.sort((a, b) => a.at - b.at).map(({ id, kind, by }) => ({ id, kind, mine: by === me })))
  res.headers.set('cache-control', 'no-store')
  return res
}

/** 링크를 아는 사람은 누구나 한 장씩 올린다. 화면에서 줄여 보낸 JPEG만 받는다. */
export async function onRequestPost(ctx: Ctx): Promise<Response> {
  if (!sameOrigin(ctx.request)) return forbidden()
  const kind = new URL(ctx.request.url).searchParams.get('kind')
  const token = ctx.request.headers.get('x-guest-token') ?? ''
  if ((kind !== 'receipt' && kind !== 'trip') || !SHARE_ID.test(token)) return json({ message: '잘못된 요청' }, 400)
  if (Number(ctx.request.headers.get('content-length') ?? 0) > MAX_GUEST_BYTES) return json({ message: '사진이 너무 큽니다' }, 413)
  if (!(await shared(ctx))) return gone()
  const buf = await ctx.request.arrayBuffer()
  if (buf.byteLength > MAX_GUEST_BYTES) return json({ message: '사진이 너무 큽니다' }, 413)
  const head = new Uint8Array(buf.slice(0, 3))
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return json({ message: '사진 형식이 잘못되었습니다' }, 400)
  if ((await listGuests(ctx.env.SHARES, ctx.params.id)).length >= MAX_GUEST_PHOTOS) return json({ message: '더 올릴 수 없습니다' }, 409)
  const id = crypto.randomUUID()
  await ctx.env.SHARES.put(guestPrefix(ctx.params.id) + id, buf, { metadata: { kind, by: await sha256(token), at: Date.now() } })
  return json({ id }, 201)
}
