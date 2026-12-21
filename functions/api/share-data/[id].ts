import { json, SHARE_ID } from '../../../shared/http'

interface Ctx { env: { SHARES: { get(key: string): Promise<string | null> } }; params: { id: string } }

export async function onRequestGet(ctx: Ctx): Promise<Response> {
  if (!SHARE_ID.test(ctx.params.id)) return json({ message: '없는 링크' }, 404)
  const snap = await ctx.env.SHARES.get(`snap:${ctx.params.id}`)
  if (snap === null) return json({ message: '없는 링크' }, 404)
  return new Response(snap, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
}
