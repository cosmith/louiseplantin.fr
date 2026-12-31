import { mediaPath, readSite, validContent, validMessage } from './model.js'
import { page, adminPage } from './views.js'

const headers = {
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; img-src 'self' blob:",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cache-Control': 'no-store',
}
const json = (body, status = 200) => Response.json(body, { status, headers })
const error = (message, status = 400) => json({ error: message }, status)
const html = (str, status = 200) => new Response(str, {
  status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
})

async function bytes(request, limit) {
  if (!request.body || Number(request.headers.get('content-length')) > limit) return null
  const parts = []
  let length = 0
  for await (const chunk of request.body) {
    length += chunk.byteLength
    if (length > limit) return null
    parts.push(chunk)
  }
  return new Blob(parts).arrayBuffer()
}

async function parse(request, limit) {
  const buffer = await bytes(request, limit)
  if (!buffer) return null
  const body = new TextDecoder().decode(buffer)
  if (request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(body))
  }
  try { return JSON.parse(body) } catch { return null }
}

function fileType(buffer) {
  const start = new Uint8Array(buffer, 0, 12)
  const magic = String.fromCharCode(...start)
  if (magic.startsWith('RIFF') && magic.endsWith('WEBP')) return 'webp'
  if (magic.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if (magic.startsWith('\xff\xd8\xff')) return 'jpg'
}

async function admin(request, env, path, local) {
  const { DB, MEDIA } = env
  const method = request.method
  if (path === '/admin' && method === 'GET') return html(adminPage(local))
  if (path === '/admin/content') {
    if (method === 'GET') return json(await readSite(DB))
    if (method === 'PUT') {
      const body = await parse(request, 700_000)
      if (!Number.isSafeInteger(body?.revision) || !validContent(body.data)) {
        return error('Vérifiez les champs, les images, les adresses et les identifiants des projets.')
      }
      const result = await DB.prepare('UPDATE site SET content=?, revision=revision+1 WHERE id=1 AND revision=?')
        .bind(JSON.stringify(body.data), body.revision).run()
      return result.meta.changes ? json({ revision: body.revision + 1 })
        : error('Cette version a changé. Rechargez la page avant de reprendre vos modifications.', 409)
    }
  }
  if (path === '/admin/preview' && method === 'POST') {
    const body = await parse(request, 2_100_000)
    let data
    try { data = JSON.parse(body?.draft) } catch { return error('Aperçu trop volumineux.') }
    if (!validContent(data)) return error('Complétez les champs avant de prévisualiser.')
    const preview = new URL(request.url)
    preview.pathname = body.path || '/'
    return html(page(preview, data).body.replace('<body>', '<body class="preview"><aside>Aperçu des modifications</aside>'))
  }
  if (path === '/admin/image' && method === 'POST') {
    const body = await bytes(request, 3_600_000)
    if (!body) return error('Image trop lourde ou vide.', 413)
    let files
    try { files = await new Response(body, { headers:{'Content-Type':request.headers.get('content-type')} }).formData() }
    catch { return error('Format non accepté.', 415) }
    const full = files.get('image')
    const preview = files.get('preview')
    if (!(full instanceof Blob) || !(preview instanceof Blob) || full.size < 12 || preview.size < 12) {
      return error('Les deux formats de l’image sont requis.')
    }
    if (full.size > 3_000_000 || preview.size > 590_000) return error('Image trop lourde.', 413)
    const type = fileType(await full.slice(0,12).arrayBuffer())
    if (!type || fileType(await preview.slice(0,12).arrayBuffer()) !== type) return error('Format non accepté.', 415)
    const id = crypto.randomUUID()
    const key = id + '.' + type
    const [main, small] = await Promise.all([full.arrayBuffer(), preview.arrayBuffer()])
    await Promise.all([MEDIA.put(key, main), MEDIA.put(id + '-sm.' + type, small)])
    return json({ src: '/media/' + key }, 201)
  }
  if (path === '/admin/messages' && method === 'GET') {
    const { results } = await DB.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 100').all()
    return json(results)
  }
  const id = path.match(/^\/admin\/messages\/(\d+)$/)?.[1]
  if (id && method === 'DELETE') {
    await DB.prepare('DELETE FROM messages WHERE id=?').bind(Number(id)).run()
    return json({ ok: true })
  }
  return error('Requête inconnue.', 404)
}

function hasInbox(env, local) {
  return local || Boolean(env.DB && env.CONTACT_LIMIT && env.ACCESS_TEAM && env.ACCESS_AUD && env.EDITOR_EMAILS)
}

async function contact(request, env, local) {
  if (!hasInbox(env, local)) {
    return error('La messagerie est désactivée. Merci de me contacter par email.', 503)
  }
  const { success } = await env.CONTACT_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'local' })
  if (!success) return error('Veuillez patienter une minute avant de réessayer.', 429)
  const m = await parse(request, 80_000)
  if (!validMessage(m) || m.website) return error('Veuillez vérifier vos coordonnées et votre message.')
  await env.DB.prepare('INSERT INTO messages(firstName,lastName,organization,eventDate,email,message) VALUES (?,?,?,?,?,?)')
    .bind(m.firstName, m.lastName, m.organization, m.eventDate, m.email, m.message).run()
  return request.headers.get('accept') === 'application/json' ? json({ ok: true }, 201)
    : new Response(null, { status: 303, headers: { ...headers, Location: '/contact?envoye=1' } })
}

export async function handle(request, env, authorize, local = false) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  const read = request.method === 'GET' || request.method === 'HEAD'
  if (!read && request.headers.get('Origin') !== url.origin) return error('Origine non autorisée.', 403)
  try {
    if (path === '/admin' || path.startsWith('/admin/')) {
      if (!await authorize(request, env)) return error('Connexion requise.', 403)
      const response = await admin(request, env, path, local)
      response.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return response
    }
    if (path === '/contact' && request.method === 'POST') return await contact(request, env, local)
    if (!read) return error('Méthode non autorisée.', 405)
    const ext = path.replace(/-sm\./, '.').match(mediaPath)?.[1]
    if (ext) {
      const image = await env.MEDIA.get(path.slice(7), 'stream')
      if (!image) return error('Image introuvable.', 404)
      return new Response(image, { headers: {
        ...headers, 'Content-Type': 'image/' + (ext === 'jpg' ? 'jpeg' : ext),
        'Cache-Control': 'public, max-age=31536000, immutable',
      } })
    }
    const { data } = await readSite(env.DB)
    const { body, status } = page(url, data, hasInbox(env, local))
    return html(request.method === 'HEAD' ? null : body, status)
  } catch {
    return error('Service temporairement indisponible. Réessayez dans quelques instants.', 503)
  }
}
