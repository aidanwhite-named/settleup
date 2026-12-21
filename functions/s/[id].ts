interface Ctx { request: Request; env: { ASSETS: { fetch(req: Request | string): Promise<Response> } } }

/** 공유 페이지: 앱의 index.html을 내려 주면 main.tsx가 /s/:id 경로를 보고 SharePage를 그린다 */
export async function onRequestGet(ctx: Ctx): Promise<Response> {
  return ctx.env.ASSETS.fetch(new Request(new URL('/', ctx.request.url).toString()))
}
