import { SHARE_ID, shareCard, type ShareCard } from '../../shared/http'

interface KV { getWithMetadata(key: string, type: 'stream'): Promise<{ value: ReadableStream<Uint8Array> | null; metadata: unknown }> }
interface Ctx { request: Request; env: { ASSETS: { fetch(req: Request | string): Promise<Response> }; SHARES: KV }; params: { id: string } }

const MAX_PEEK = 256 * 1024

/** 공유할 때 적어 둔 이름과 날짜. 적기 전에 만든 공유는 내용이 작을 때만 읽어 본다(큰 사진 묶음을 풀면 시간 제한에 걸린다). */
async function cardOf(kv: KV, id: string): Promise<ShareCard | null> {
  const { value, metadata } = await kv.getWithMetadata(`snap:${id}`, 'stream')
  if (!value) return null
  const reader = value.getReader()
  if (metadata) { await reader.cancel(); return shareCard(metadata) }
  const text = new TextDecoder()
  let body = ''
  for (;;) {
    const { done, value: part } = await reader.read()
    if (done) return shareCard(JSON.parse(body + text.decode()).trip)
    body += text.decode(part, { stream: true })
    if (body.length > MAX_PEEK) { await reader.cancel(); return null }
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/** 공유 페이지: 앱의 index.html을 내려 주면 main.tsx가 /s/:id 경로를 보고 SharePage를 그린다. 메신저의 링크 미리보기에 쓸 이름과 날짜를 넣어 준다. */
export async function onRequestGet(ctx: Ctx): Promise<Response> {
  const page = await ctx.env.ASSETS.fetch(new Request(new URL('/', ctx.request.url).toString()))
  // 미리보기를 못 만들어도 페이지는 열려야 한다
  const card = SHARE_ID.test(ctx.params.id) ? await cardOf(ctx.env.SHARES, ctx.params.id).catch(() => null) : null
  if (!card) return page
  const { origin } = new URL(ctx.request.url)
  const tags = [
    ['og:type', 'website'],
    ['og:title', card.name],
    ['og:description', card.startDate === card.endDate ? card.startDate : `${card.startDate} ~ ${card.endDate}`],
    ['og:url', `${origin}/s/${ctx.params.id}`],
    ['og:image', `${origin}/icon-512.png`],
    ['og:image:width', '512'],
    ['og:image:height', '512'],
  ].map(([k, v]) => `<meta property="${k}" content="${esc(v)}" />`).join('\n    ')
  const html = (await page.text()).replace(/<title>.*?<\/title>/, () => `<title>${esc(card.name)}</title>\n    ${tags}`)
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } })
}
