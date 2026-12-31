// Développement uniquement. Ni ce module ni l'accès local ne sont importés par le Worker.
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { handle } from '../server/app.js'

export function localBindings(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec(readFileSync('migrations/0001_site.sql','utf8'))
  db.exec('CREATE TABLE IF NOT EXISTS media (key TEXT PRIMARY KEY, body BLOB)')
  const limits = new Map()
  return {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql)
        let args = []
        return {
          bind(...params) { args = params; return this },
          first: () => statement.get(...args),
          all: () => ({ results: statement.all(...args) }),
          run: () => ({ meta: statement.run(...args) }),
        }
      },
    },
    MEDIA: {
      get: key => db.prepare('SELECT body FROM media WHERE key=?').get(key)?.body,
      put: (key, body) => db.prepare('INSERT INTO media VALUES (?,?)').run(key, new Uint8Array(body)),
    },
    CONTACT_LIMIT: {
      limit({ key }) {
        const now = Date.now()
        const previous = (limits.get(key) || []).filter(t => now - t < 60000)
        limits.set(key,[...previous,now])
        return { success: previous.length < 5 }
      },
    },
  }
}

const files = { '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.webp':'image/webp', '.txt':'text/plain' }
export function localServer(env = localBindings()) {
  const server = createServer(async (req,res) => {
    const host = req.headers.host
    if (!['localhost', '127.0.0.1'].some(name => host === name + ':' + server.address().port)) {
      return res.writeHead(403).end()
    }
    const url = new URL(req.url, 'http://' + host)
    if (url.host !== host) return res.writeHead(403).end()
    const file = 'site/public' + url.pathname
    const type = files[extname(file)]
    let response
    if (type && existsSync(file)) {
      response = new Response(readFileSync(file), { headers: {
        'Content-Type': type, 'Cache-Control': type.startsWith('text') ? 'no-cache' : 'public,max-age=604800',
      } })
    } else {
      const body = ['GET','HEAD'].includes(req.method) ? null : req
      response = await handle(new Request(url, { method: req.method, headers: req.headers, body, duplex:'half' }),
        env, () => true, true)
    }
    let bytes = new Uint8Array(await response.arrayBuffer())
    const headers = Object.fromEntries(response.headers)
    if (/\bgzip\b/.test(req.headers['accept-encoding']) && headers['content-type']?.startsWith('text/')) {
      bytes = gzipSync(bytes)
      headers['content-encoding'] = 'gzip'
    }
    res.writeHead(response.status,headers).end(bytes)
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  mkdirSync('site/.local',{recursive:true})
  const port = Number(process.env.PORT || 4321)
  localServer(localBindings('site/.local/preview.sqlite')).listen(port, '127.0.0.1', () =>
    console.log('Aperçu local uniquement http://127.0.0.1:' + port))
}
