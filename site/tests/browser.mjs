import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { localServer } from '../scripts/local.mjs'
import { sections } from '../server/model.js'
import seed from '../content.json' with {type:'json'}

const server = localServer().listen(0,'127.0.0.1')
await once(server,'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({channel:'chrome',headless:true})
const issues = []
await mkdir('test-results/screens',{recursive:true})
const galleryPath = '/facilitation-graphique/rencontres-departementales-de-la-nature'
const pages = ['/',...Object.values(sections).map(s => '/' + s), galleryPath,
  '/bande-dessinee/perfecto', '/illustration/fete-des-tulipes','/admin']
const device = async width => {
  const page = await browser.newPage({locale:'fr-FR',viewport:{width,height:width < 700 ? 844 : 900}, hasTouch: width < 700 })
  page.on('pageerror',err=>issues.push(err.message))
  page.on('response',r=>{ if (r.status()>=400) issues.push(r.status() + ' ' + r.url()) })
  page.setDefaultTimeout(4500)
  return page
}
try {
  for (const width of [320,390,540,768,961,1280,1440,1920]) {
    const page = await device(width)
    for (const path of pages) {
      await page.goto(origin+path)
      if (path === '/admin') await page.waitForSelector('#editor h1')
      await page.evaluate(()=>document.fonts.ready)
      const bad = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('h1,h2,input,textarea,.card,.tags a,summary,header a,header button,.admin nav button')]
        return nodes.filter(n => n.getBoundingClientRect().left < -1 || n.getBoundingClientRect().right > innerWidth + 1)
          .map(n=>n.outerHTML.slice(0,100))
      })
      if (bad.length) issues.push({width,path,bad})
      if ([390,1440].includes(width)) {
        await page.evaluate(async () => {
          await Promise.all([...document.images].filter(img=>img.src).map(img=>{
            img.loading = 'eager'
            return img.decode()
          }))
        })
        await page.screenshot({path:'test-results/screens/'+width+'-'+(path.slice(1).replaceAll('/','-') || 'accueil')+'.png',fullPage:true})
      }
    }
    await page.close()
    console.log('Mise en page',width)
  }

  for (const width of [390,1440]) {
    const page = await device(width)
    await page.goto(origin)
    assert.equal(await page.locator('.entries a').count(),3)
    await page.locator('.entries a').first().click()
    assert.ok(page.url().endsWith('/facilitation-graphique'))
    assert.ok((await page.locator('.card img').first().boundingBox()).y < (width < 700 ? 360 : 460))
    await page.locator('.intro summary').click()
    assert.ok(await page.locator('.intro details p').first().isVisible())
    await page.goto(origin)
    if (width === 390) {
      await page.click('#menu')
      assert.equal(await page.locator('#navigation a:visible').count(),6)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#navigation a:visible').count(),0)
      await page.click('#menu')
    }
    await page.click('#navigation a[href="/facilitation-graphique"]')
    await page.locator('.filters summary').click()
    await page.locator('.tags a').filter({hasText:'Écologie'}).click()
    assert.equal(await page.locator('.card').count(),seed.projects.filter(p=>p.category==='facilitation' && p.tags.includes('Écologie')).length)
    await page.getByText('Tout',{exact:true}).click()
    await page.locator('.card').first().click()
    assert.equal(page.url(),origin+galleryPath)
    await page.click('.stage [data-step="1"]')
    assert.match(await page.textContent('.counter'),/2 \/ 4/)
    await page.locator('.thumbs a').last().click()
    await page.click('#zoom')
    await page.locator('dialog img').evaluate(img=>img.decode())
    assert.equal(await page.locator('dialog[open] a[href]').count(),0)
    await page.locator('[data-scale="1"]').click()
    assert.equal(await page.locator('[data-scale="0"]').textContent(),'150 %')
    const box = await page.locator('.viewer').boundingBox()
    await page.mouse.move(width/2, box.y + box.height/2)
    await page.mouse.down()
    await page.mouse.move(width/2+40, box.y + box.height/2)
    await page.mouse.up()
    assert.match(await page.locator('dialog img').evaluate(img=>img.style.transform), /translate\(40px/)
    await page.locator('[data-scale="0"]').click()
    await page.locator('.viewer').click()
    assert.equal(await page.locator('[data-scale="0"]').textContent(),'250 %')
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('[data-scale="0"]').textContent(),'100 %')
    assert.match(await page.locator('dialog img').getAttribute('src'),/nature.webp/)
    await page.keyboard.press('ArrowLeft')
    await page.click('dialog .close')
    await page.click('.expand')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('dialog[open]').count(),0)
    await page.click('.invitation a')
    assert.ok(page.url().endsWith('/contact'))
    await page.goto(origin+'/bande-dessinee/perfecto')
    assert.equal(await page.locator('#facing').isVisible(),width > 760)
    await page.click('.stage [data-step="1"]')
    assert.equal(await page.textContent('.counter'),width < 760 ? '2 / 4':'3 / 4')
    if (width < 760) {
      await page.locator('.stage').evaluate(el=>{
        const fire=(name,x)=>el.dispatchEvent(new TouchEvent(name,{bubbles:true,[name==='touchstart'?'touches':'changedTouches']:[new Touch({identifier:1,target:el,clientX:x,clientY:100})]}))
        fire('touchstart',260); fire('touchend',90)
      })
      assert.equal(await page.textContent('.counter'),'3 / 4')
    }
    await page.click('a.signature')
    await page.goto(origin+'/faq')
    for (const q of await page.locator('summary').all()) await q.click()
    assert.equal(await page.locator('details[open]').count(),3)
    await page.locator('details a').click()
    assert.equal(page.url(),origin+'/contact')
    assert.equal(await page.locator('h2 a').getAttribute('href'),seed.text.appointmentUrl)
    await page.click('button[type=submit]')
    assert.ok(await page.locator('form:invalid').count())
    for (const [field,value] of Object.entries({firstName:'Test',lastName:'Local',email:'test@example.com',message:'Message isolé',organization:'',eventDate:'2027-01-31'})) {
      await page.fill('[name='+field+']',value)
    }
    await page.click('button[type=submit]')
    await page.getByText(seed.text.sent).waitFor()
    assert.equal(await page.inputValue('[name=message]'),'')
    await page.goto(origin+'/a-propos')
    await page.getByText('écologie',{exact:true}).click()
    assert.ok(page.url().includes('theme='))
    await page.close()
    console.log('Interactions publiques',width)
  }

  const page = await device(390)
  await page.goto(origin+'/admin')
  for (const key of ['navigation','categories','about','contact','art','messages']) {
    await page.click('[data-key='+key+']')
  }
  await page.getByText('Message isolé').first().waitFor()
  page.on('dialog',d=>d.accept())
  await page.getByText('Supprimer').first().click()
  await page.waitForFunction(()=>document.querySelectorAll('article').length===1)
  await page.click('[data-key=home]')
  await page.fill('[name=title]','Titre temporaire')
  const [popup] = await Promise.all([page.waitForEvent('popup'),page.click('#preview')])
  await popup.waitForLoadState()
  assert.equal(await popup.textContent('h1'),'Titre temporaire')
  await popup.close()
  await page.click('[data-key=faq]')
  await page.getByText('Ajouter une question').click()
  await page.fill('details[open] [name=question]','Question temporaire')
  await page.fill('details[open] [name=answer]','Réponse temporaire')
  await page.click('[data-key=projects]')
  await page.getByText('Ajouter un projet').click()
  await page.fill('[name=title]','Projet temporaire')
  await page.fill('[name=tags]','Test, Nature')
  await page.locator('select').nth(1).selectOption('illustration')
  await page.locator('input[type=file]').first().setInputFiles('site/public/art/signature.webp')
  await page.waitForSelector('.image-editor img[src^="/media/"]')
  await page.locator('input[multiple]').setInputFiles(['site/public/art/nature-sm.webp','site/public/art/portrait-sm.webp'])
  await page.waitForFunction(()=>document.querySelectorAll('.image-editor img').length===3)
  await page.getByText('Descendre',{exact:true}).first().click()
  await page.click('#save')
  await page.getByText('Modifications enregistrées.').waitFor()
  await page.goto(origin)
  assert.equal(await page.textContent('h1'),'Titre temporaire')
  await page.goto(origin+'/faq')
  await page.getByText('Question temporaire').click()
  await page.getByText('Réponse temporaire').waitFor()
  await page.goto(origin+'/illustration/projet-temporaire')
  assert.equal(await page.textContent('h1'),'Projet temporaire')
  assert.equal(await page.textContent('.counter'),'1 / 3')
  await page.goto(origin+'/admin')
  await page.click('[data-key=projects]')
  await page.locator('#editor > .actions .remove').click()
  await page.click('#save')
  await page.getByText('Modifications enregistrées.').waitFor()
  console.log('Administration, aperçu, formulaire et galerie')
  assert.deepEqual(issues,[])
} finally {
  await browser.close()
  server.close()
}
