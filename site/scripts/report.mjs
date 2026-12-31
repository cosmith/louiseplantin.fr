import { readFile,writeFile } from 'node:fs/promises'
import { basename } from 'node:path'

const folder = 'test-results/audits/'
const data = JSON.parse(await readFile(folder + 'results.json','utf8'))
const seconds = ms => (ms/1000).toFixed(2).replace('.',',') + ' s'
const filename = row => row.mode + '-' + (row.path.slice(1).replaceAll('/','-') || 'accueil') + '.html'
const rows = data.map(row => {
  const name = basename(filename(row))
  if (!/^[a-z0-9-]+\.html$/.test(name)) throw Error('Chemin inattendu')
  const label = row.path === '/' ? 'Accueil' : row.path.split('/').pop().replaceAll('-',' ')
  return `<tr><th><a href="${name}">${label}</a></th>${row.scores.map(n=>`<td class="score">${n}</td>`).join('')}
    <td>${seconds(row.metrics['largest-contentful-paint'])}</td><td>${row.metrics['cumulative-layout-shift']}</td>
    <td>${Math.round(row.metrics['total-blocking-time'])} ms</td></tr>`
})
const page = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Louise Plantin · Audits Lighthouse locaux</title>
<style>
body{max-width:1100px;margin:50px auto;padding:0 6vw;color:#102e48;font:16px/1.5 system-ui}
h1,h2{line-height:1.15} h2{margin-top:42px}
p{max-width:75ch}div{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:10px 12px;text-align:right;border-bottom:1px solid #dfeae8;white-space:nowrap}
th:first-child{text-align:left;white-space:normal}thead{background:#e8f7f5}
a,.score{color:#00615d;font-weight:650}a{text-underline-offset:3px}a:hover{color:#813326}
</style></head>
<body><h1>Louise Plantin · Audits Lighthouse</h1>
<p>Mesures locales sur le contenu initial avec Chrome et les profils standard de Lighthouse. Chaque lien ouvre le rapport détaillé de la page. Les quatre notes sont sur 100.</p>
<p>Le serveur local utilise SQLite et la compression gzip. Ces mesures n’incluent ni le réseau Cloudflare ni les données de visiteurs réels. Les scores peuvent varier entre les exécutions.</p>
${['mobile','desktop'].map(mode=>`<h2>${mode === 'mobile' ? 'Mobile' : 'Ordinateur'}</h2><div>
<table><thead><tr><th>Page</th><th>Performance</th><th>Accessibilité</th><th>Bonnes pratiques</th><th>SEO</th><th>LCP</th><th>CLS</th><th>TBT</th></tr></thead>
<tbody>${rows.filter((_,i)=>data[i].mode===mode).join('')}</tbody></table></div>`).join('')}
<p>Le LCP indique le délai d’affichage de l’élément principal. Le CLS mesure les décalages de mise en page. Le TBT correspond au temps total de blocage du fil principal.</p>
</body></html>`
await writeFile(folder+'index.html',page)
