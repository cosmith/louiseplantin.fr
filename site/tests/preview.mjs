import assert from 'node:assert/strict'
import { sections } from '../server/model.js'

// Contrôle en lecture seule, sans redirection possible vers le site principal.
const origin = 'https://test-v3.louiseplantin.fr'
const pages = ['/', ...Object.values(sections).map(section => '/' + section),
  '/facilitation-graphique/rencontres-departementales-de-la-nature','/illustration/fete-des-tulipes','/bande-dessinee/perfecto']
const admin = ['/admin', '/admin/', '/admin/content', '/admin/messages', '/admin/image',
  '/admin/preview', '/admin/editor.js', '/admin/editor.css']

for (const path of [...pages, ...admin]) {
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
  if (admin.includes(path)) {
    if (!process.env.LP_V3_ACCESS_TEAM) {
      assert.equal(response.status,path.includes('.') ? 200 : 403,path)
      await response.body?.cancel()
      console.log(response.status,path)
      continue
    }
    assert.equal(response.status, 302, path)
    const login = new URL(response.headers.get('location') ?? '', origin)
    assert.match(login.origin, /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/, path)
    if (process.env.LP_V3_ACCESS_TEAM) assert.equal(login.origin, process.env.LP_V3_ACCESS_TEAM, path)
    assert.equal(login.pathname, '/cdn-cgi/access/login/test-v3.louiseplantin.fr', path)
    await response.body?.cancel()
    console.log(response.status, path, '→ Cloudflare Access')
    continue
  }
  assert.equal(response.status, 200, path)
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, path)
  const html = await response.text()
  assert.ok(html.includes('<h1>'), path)
  if (path === '/') assert.match(html,/class="entries"/)
  if (path === '/contact') {
    assert.ok(html.includes('href="https://cal.com/louiseplantin"'))
    assert.ok(!html.includes('<form'))
  }
  console.log(response.status, path)
}
