// 단축키로 여는 화면에서도 경로 계산이 되도록, 배포용 함수(functions/api/route.ts)를 그대로 불러 쓴다.
import fs from 'node:fs/promises'
import path from 'node:path'

async function restKey(root) {
  const text = await fs.readFile(path.join(root, '.dev.vars'), 'utf8').catch(() => '')
  return /^\s*KAKAO_REST_KEY\s*=\s*"?([^"\r\n]+?)"?\s*$/m.exec(text)?.[1] ?? ''
}

export function routeApi(root) {
  return {
    name: 'settleup-route-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/route', async (req, res) => {
        let out
        try {
          const { onRequestGet } = await server.ssrLoadModule('/functions/api/route.ts')
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !k.startsWith(':')) headers.set(k, v)
          const request = new Request(`http://${req.headers.host}${req.originalUrl}`, { headers })
          out = await onRequestGet({ request, env: { KAKAO_REST_KEY: await restKey(root) } })
        } catch (e) {
          console.error('[settleup] 경로 계산 오류:', e.message)
          out = new Response(JSON.stringify({ code: 502, message: '경로를 계산하지 못했습니다. 인터넷 연결을 확인하세요' }), { status: 502 })
        }
        res.statusCode = out.status
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(await out.text())
      })
    },
  }
}
