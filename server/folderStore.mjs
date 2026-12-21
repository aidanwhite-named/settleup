// 이 PC에서 실행할 때 기록을 프로젝트의 data 폴더에 파일로 저장한다.
//   data/trips/<id>.json, data/entries/<id>.json, data/photos/<id>.jpg
import fs from 'node:fs/promises'
import path from 'node:path'

const ID = /^[A-Za-z0-9_-]{1,80}$/
const MAX_BODY = 25 * 1024 * 1024
const PHOTO_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

const missing = e => { if (e.code === 'ENOENT') return null; throw e }

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = []
    let size = 0
    req.on('data', c => {
      size += c.length
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy() } else parts.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(parts)))
    req.on('error', reject)
  })
}

/** 다른 웹사이트가 이 PC의 기록을 읽거나 바꾸지 못하게, 이 앱의 화면에서 온 요청만 받는다. */
export function allowed(req) {
  const host = req.headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false
  if (req.headers['x-settleup'] !== '1') return false
  const origin = req.headers.origin
  return !origin || origin === `http://${host}`
}

export function createHandler(root) {
  const dir = store => path.join(root, store)
  const jsonFile = (store, id) => path.join(dir(store), `${id}.json`)
  // 쓰기와 읽기가 겹치지 않도록 한 번에 하나씩 처리한다
  let queue = Promise.resolve()
  const inTurn = job => {
    const run = queue.then(job)
    queue = run.catch(() => {})
    return run
  }

  async function write(file, data) {
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file + '.tmp', data)
    await fs.rename(file + '.tmp', file) // 쓰다가 꺼져도 원래 파일은 남는다
  }
  async function list(store, strict = false) {
    const names = (await fs.readdir(dir(store)).catch(missing)) ?? []
    const all = await Promise.all(names.filter(n => n.endsWith('.json')).map(async n => {
      try { return JSON.parse(await fs.readFile(path.join(dir(store), n), 'utf8')) }
      catch (e) { if (strict) throw e; console.warn(`[settleup] 읽지 못한 파일: ${store}/${n} (${e.message})`); return null }
    }))
    return all.filter(Boolean)
  }
  async function findPhoto(id) {
    for (const [ext, type] of Object.entries(PHOTO_TYPES)) {
      const file = path.join(dir('photos'), `${id}.${ext}`)
      const data = await fs.readFile(file).catch(missing)
      if (data) return { file, type, data }
    }
    return null
  }

  return async function handle(req, res) {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.statusCode = status
      res.setHeader('content-type', type)
      res.setHeader('cache-control', 'no-store')
      res.setHeader('x-content-type-options', 'nosniff')
      res.end(body)
    }
    try {
      if (!allowed(req)) return send(403, '{}')
      const url = new URL(req.url, 'http://localhost')
      const [store, id, extra] = url.pathname.split('/').filter(Boolean)
      if (url.pathname === '/all' && req.method === 'GET') {
        // 깃허브와 맞출 때 쓴다. 못 읽는 파일이 있으면 지워진 것으로 오해하지 않게 실패시킨다
        return send(200, JSON.stringify(await inTurn(async () => ({
          trips: await list('trips', true),
          entries: await list('entries', true),
          photos: ((await fs.readdir(dir('photos')).catch(missing)) ?? []).filter(n => PHOTO_TYPES[path.extname(n).slice(1)]).map(n => path.parse(n).name),
        }))))
      }
      if (!['trips', 'entries', 'photos', 'state'].includes(store) || extra !== undefined || (id !== undefined && !ID.test(id))) return send(400, '{}')
      if (id === undefined) {
        if (req.method !== 'GET' || store === 'photos' || store === 'state') return send(405, '{}')
        const trip = url.searchParams.get('trip')
        const all = await inTurn(() => list(store))
        return send(200, JSON.stringify(trip === null ? all : all.filter(e => e.tripId === trip)))
      }
      if (req.method === 'GET') {
        if (store === 'photos') {
          const p = await inTurn(() => findPhoto(id))
          return p ? send(200, p.data, p.type) : send(404, '{}')
        }
        const text = await inTurn(() => fs.readFile(jsonFile(store, id), 'utf8').catch(missing))
        return text === null ? send(404, '{}') : send(200, text)
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        if (store === 'photos') {
          const ext = Object.keys(PHOTO_TYPES).find(k => PHOTO_TYPES[k] === req.headers['content-type']) ?? 'jpg'
          await inTurn(() => write(path.join(dir('photos'), `${id}.${ext}`), body))
          return send(200, '{}')
        }
        let value
        try { value = JSON.parse(body.toString('utf8')) } catch { return send(400, '{}') }
        if (value?.id !== id) return send(400, '{}')
        await inTurn(() => write(jsonFile(store, id), JSON.stringify(value, null, 2)))
        return send(200, '{}')
      }
      if (req.method === 'DELETE') {
        await inTurn(async () => {
          const file = store === 'photos' ? (await findPhoto(id))?.file : jsonFile(store, id)
          if (file) await fs.unlink(file).catch(missing)
        })
        return send(200, '{}')
      }
      return send(405, '{}')
    } catch (e) {
      console.error('[settleup] 저장 오류', e)
      send(e.status ?? 500, '{}')
    }
  }
}

/** 개발 서버(단축키로 여는 화면)에만 붙는다. 배포한 앱은 지금처럼 브라우저에 저장한다. */
export function folderStore(root) {
  return {
    name: 'settleup-folder-store',
    apply: 'serve',
    configureServer(server) { server.middlewares.use('/local', createHandler(root)) },
    transformIndexHtml: () => [{ tag: 'script', children: 'window.__SETTLEUP_FOLDER__ = true', injectTo: 'head-prepend' }],
  }
}
