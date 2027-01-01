import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { handle } from '../server/app.js'
import { validContent, sections, categories } from '../server/model.js'
import worker, { isEditor } from '../server/worker.js'
import { localBindings } from '../scripts/local.mjs'
import seed from '../content.json' with { type:'json' }

const origin = 'https://test-v3.louiseplantin.fr'
const request = (path, method = 'GET', body, from = origin) => new Request(origin+path,{
  method, body: body && (body instanceof Uint8Array ? body : JSON.stringify(body)),
  headers:{ Origin:from, 'Content-Type':'application/json', Accept:'application/json' },
})
const dev = (env, ...args) => handle(request(...args),env,()=>true,true)
const message = { firstName:'Essai',lastName:'Local',email:'test@example.com',message:'Test local',organization:'',eventDate:'' }

test('Catalogue, chemins des projets, liens internes, ressources locales et filtres', async () => {
  const env = localBindings()
  assert.ok(validContent(seed))
  const paths = ['/',...Object.values(sections).map(slug => '/' + slug),
    ...seed.projects.map(p => '/' + sections[p.category] + '/' + p.slug)]
  const links = new Set()
  for (const path of paths) {
    const response = await worker.fetch(request(path),env)
    const html = await response.text()
    assert.equal(response.status,200,path)
    assert.equal(html.match(/<h1>/g).length,1)
    assert.doesNotMatch(html,/undefined|NaN|Lorem ipsum|Ulliquat/)
    for (const m of html.matchAll(/(?:src|href|data-slide)="(\/[^"]*)"/g)) links.add(m[1])
  }
  for (const path of links) {
    if (path.includes('.')) assert.ok(existsSync('site/public'+path),path)
    else assert.equal((await worker.fetch(request(path),env)).status,200,path)
  }
  for (const c of categories) {
    const all = seed.projects.filter(p=>p.category === c)
    for (const tag of new Set(all.flatMap(p=>p.tags))) {
      const url = '/' + sections[c] + '?theme=' + encodeURIComponent(tag)
      const html = await (await dev(env,url)).text()
      assert.equal(html.match(/class="card /g).length,all.filter(p=>p.tags.includes(tag)).length)
    }
  }
  assert.equal((await dev(env,'/page-absente')).status,404)
  assert.equal((await dev(env,'/faq/inconnue')).status,404)
})

test('Une BD sans planche ne répète pas la couverture et conserve le zoom', async () => {
  const env = localBindings()
  for (const p of seed.projects.filter(p => p.category === 'bd')) {
    const markup = await (await dev(env, '/bande-dessinee/' + p.slug)).text()
    assert.ok(markup.includes('id="zoom"'))
    assert.equal(markup.includes('class="cover"'), p.images.length > 0)
    assert.equal(markup.includes('class="counter"'), p.images.length > 1)
    assert.equal(markup.includes('class="thumbs"'), p.images.length > 1)
    if (!p.images.length) assert.equal(markup.split('src="' + p.cover + '"').length - 1, 1)
  }
})

test('Accès limité aux adresses exactes, même avec deux éditeurs', async () => {
  const allowed = 'first@example.org, second@example.net'
  assert.ok(isEditor('FIRST@example.org', allowed))
  assert.ok(isEditor('second@example.net', allowed))
  for (const other of [null, '', 'second@example.org', 'second@example.net.test', 'first+extra@example.org']) {
    assert.ok(!isEditor(other, allowed))
  }
  assert.ok(!isEditor('first@example.org', ''))
  const { DB, MEDIA } = localBindings()
  const env = { DB, MEDIA, EDITOR_EMAILS:allowed, ACCESS_TEAM:'https://example.cloudflareaccess.com', ACCESS_AUD:'test' }
  const req = request('/admin/content')
  req.headers.set('Cf-Access-Authenticated-User-Email', 'first@example.org')
  assert.equal((await worker.fetch(req,env)).status,403)
  assert.equal((await worker.fetch(request('/contact','POST',message),env)).status,503)
})

test('Sans configuration Access, la version Cloudflare ne permet aucune administration', async () => {
  const env = localBindings()
  for (const host of ['test.louiseplantin.fr','louiseplantin.fr','www.louiseplantin.fr','example.workers.dev']) {
    assert.equal((await worker.fetch(new Request('https://' + host + '/'),env)).status,404)
  }
  for (const path of ['/admin','/admin/','/admin/content','/admin/image','/admin/messages','/admin/preview']) {
    for (const method of ['GET','PUT','POST','DELETE']) {
      assert.equal((await worker.fetch(request(path,method),env)).status,403)
    }
  }
  assert.equal((await worker.fetch(request('/contact','POST',message),env)).status,503)
  assert.equal((await dev(env,'/admin/content','PUT',{},'https://example.com')).status,403)
  assert.equal((await dev(env,'/contact','POST',message,'https://example.org')).status,403)
})

test('Enregistrement, isolation de l’aperçu, gestion des conflits et validation des champs', async () => {
  const env = localBindings()
  const data = structuredClone(seed)
  data.text.title = '<em>Texte</em>'
  const args = { data, revision:0 }
  let response = await dev(env,'/admin/preview','POST',{draft:JSON.stringify(data),path:'/'})
  assert.match(await response.text(),/&lt;em&gt;Texte/)
  assert.doesNotMatch(await (await dev(env,'/')).text(),/Texte/)
  response = await dev(env,'/admin/content','PUT',args)
  assert.equal(response.status,200)
  assert.match(await (await dev(env,'/')).text(),/&lt;em&gt;Texte/)
  assert.equal((await dev(env,'/admin/content','PUT',args)).status,409)
  for (const change of [
    d=>d.projects.push(d.projects[0]), d=>d.text.festival='http://example.com',
    d=>d.art.signature='https://example.com/logo',d=>d.projects[0].images.push('invalid'),
    d=>d.text.email='a',d=>d.faq[0].question='', d=>d.projects[1].slug='a/b',
  ]) {
    const invalid = structuredClone(data)
    change(invalid)
    assert.equal((await dev(env,'/admin/content','PUT',{data:invalid,revision:1})).status,400)
  }
})

test('Téléversement, format, limite de taille et lecture des images', async () => {
  const env = localBindings()
  const image = readFileSync('site/public/art/signature.webp')
  const form = new FormData()
  form.append('image',new Blob([image]))
  form.append('preview',new Blob([image]))
  const result = await handle(new Request(origin+'/admin/image',{
    method:'POST',headers:{Origin:origin},body:form,
  }),env,()=>true,true)
  assert.equal(result.status,201)
  const { src } = await result.json()
  const response = await dev(env,src)
  assert.equal(response.headers.get('content-type'),'image/webp')
  assert.equal((await dev(env,src.replace('.', '-sm.'))).status,200)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),image)
  assert.equal((await dev(env,'/admin/image','POST',new Uint8Array(100))).status,415)
  assert.equal((await dev(env,'/admin/image','POST',new Uint8Array(3600001))).status,413)
})

test('Validation du formulaire, réception privée, suppression et limitation du débit', async () => {
  const env = localBindings()
  for (const invalid of [{email:'a'}, {eventDate:'2026-02-29'}, {website:'robot'}, {message:' '}]) {
    assert.equal((await dev(env,'/contact','POST',{...message,...invalid})).status,400)
  }
  assert.equal((await dev(env,'/contact','POST',message)).status,201)
  assert.equal((await dev(env,'/contact','POST',message)).status,429)
  const [stored] = await (await dev(env,'/admin/messages')).json()
  assert.equal(stored.message,message.message)
  assert.equal((await dev(env,'/admin/messages/'+stored.id,'DELETE')).status,200)
  assert.deepEqual(await (await dev(env,'/admin/messages')).json(),[])
})
