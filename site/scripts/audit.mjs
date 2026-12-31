import lighthouse from 'lighthouse'
import desktop from 'lighthouse/core/config/desktop-config.js'
import { launch } from 'chrome-launcher'
import { mkdir, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { localServer } from './local.mjs'

const pages = process.argv.slice(2)
if (!pages.length) pages.push('/', '/facilitation-graphique', '/bande-dessinee', '/illustration', '/a-propos',
  '/faq', '/contact', '/illustration/fete-des-tulipes', '/bande-dessinee/perfecto', '/facilitation-graphique/rencontres-departementales-de-la-nature')
const server = localServer().listen(0,'127.0.0.1')
await once(server,'listening')
const origin = 'http://127.0.0.1:' + server.address().port
await mkdir('test-results/audits',{recursive:true})
const chrome = await launch({chromeFlags:['--headless', '--disable-extensions', '--no-first-run']})
const rows = []
try {
  for (const [mode,config] of [['mobile', undefined], ['desktop', desktop]]) {
    for (const path of pages) {
      const result = await lighthouse(origin+path,{
        port: chrome.port, logLevel:'error', output:'html',
        onlyCategories:['performance','accessibility','best-practices','seo'],
      }, config)
      const { lhr,report } = result
      const scores = Object.values(lhr.categories).map(c => Math.round(c.score*100))
      const metrics = ['first-contentful-paint','largest-contentful-paint','cumulative-layout-shift','total-blocking-time','speed-index']
      const values = metrics.map(m => Math.round(lhr.audits[m].numericValue * 1000)/1000)
      const failed = Object.values(lhr.categories).flatMap(c => c.auditRefs)
        .filter(a => a.weight && lhr.audits[a.id]?.score < 1 && lhr.audits[a.id]?.score !== null).map(a => a.id)
      console.log(mode, path, scores.join('/'), values, failed.join(', '))
      const file = 'test-results/audits/' + mode + '-' + (path.slice(1).replaceAll('/','-') || 'accueil') + '.html'
      await writeFile(file, report)
      rows.push({mode,path,scores,metrics:Object.fromEntries(metrics.map((m,i)=>[m,values[i]])),failed})
    }
  }
  await writeFile('test-results/audits/results.json',JSON.stringify(rows,null,2))
  await import('./report.mjs')
} finally {
  await chrome.kill()
  server.close()
}
