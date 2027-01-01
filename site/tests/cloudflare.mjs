import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sections } from '../server/model.js'
import data from '../content.json' with { type: 'json' }

const root = '.cloudflare/output/v1/workers/default/'
const config = JSON.parse(readFileSync(root+'worker.config.json'))
assert.equal(config.name,'louiseplantin-test-v3')
assert.deepEqual(config.domains, ['test-v3.louiseplantin.fr'])
assert.equal(config.workersDev,false)
assert.equal(config.previewUrls,false)
const database = Boolean(config.env?.DB)
const editable = Boolean(config.env?.MEDIA)
if (!editable) assert.deepEqual(Object.keys(config.env ?? {}), database ? ['DB'] : [])
const mf = new Miniflare(convertV4MiniflareOptions({
  cf:false,logRequests:false,
  name:config.name,
  modules:true,
  scriptPath:root+'bundle/index.js',
  compatibilityDate:config.compatibilityDate,
  assets:{directory:root+'assets',routerConfig:{has_user_worker:true}},
  d1Databases:database ? ['DB'] : [],
  kvNamespaces:editable ? ['MEDIA'] : [],
  ratelimits:config.env?.CONTACT_LIMIT ? {CONTACT_LIMIT:{namespace_id:config.env.CONTACT_LIMIT.namespace,simple:config.env.CONTACT_LIMIT.simple}} : {},
  bindings:{ACCESS_TEAM:'',ACCESS_AUD:'',EDITOR_EMAILS:''},
  outboundService:()=>{throw Error('Aucun appel externe autorisé')},
}))
try {
  if (database) {
    const db = await mf.getD1Database('DB')
    const migration = readFileSync('migrations/0001_site.sql','utf8')
    await db.exec(migration.replace(/\s+/g,' ').replaceAll(';',';\n').trim())
    await db.prepare('UPDATE site SET content=?,revision=1 WHERE id=1 AND content IS NULL AND revision=0')
      .bind(JSON.stringify(data)).run()
  }
  const paths = ['/', ...Object.values(sections).map(s=>'/' + s),
    ...data.projects.map(p=>'/' + sections[p.category] + '/' + p.slug)]
  async function get(path) {
    const response = await mf.dispatchFetch('https://test-v3.louiseplantin.fr'+path)
    const body = await response.arrayBuffer()
    return { status:response.status, headers: response.headers, body }
  }
  for (const path of paths) {
    const response = await get(path)
    assert.equal(response.status,200,path)
    const html = new TextDecoder().decode(response.body)
    assert.ok(html.includes('<h1>'),path)
    assert.match(response.headers.get('x-robots-tag') || '', /noindex/)
    if (path === '/contact') {
      assert.match(html,/href="https:\/\/cal.com\/louiseplantin"/)
      assert.match(html,/href="mailto:contact@louiseplantin.fr"/)
      assert.doesNotMatch(html,/<form/)
    }
  }
  for (const path of ['/art/accueil.webp','/fonts/mali.woff2','/crayon.svg','/site.js','/site.css','/admin/editor.css','/admin/editor.js']) {
    assert.equal((await get(path)).status,200,path)
  }
  for (const path of ['/admin','/admin/content','/admin/messages']) assert.equal((await get(path)).status,403)
  for (const path of ['/CNAME','/originals/','/content.json','/site/.local/preview.sqlite']) assert.equal((await get(path)).status,404)
  console.log(paths.length + ' pages servies par workerd, ressources statiques vérifiées, administration fermée.')
} finally {
  await mf.dispose()
}
