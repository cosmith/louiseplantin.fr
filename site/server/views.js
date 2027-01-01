import { categories, sections } from './model.js'
import originals from '../../src/images.json' with { type:'json' }

const entities = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }
const esc = s => String(s).replace(/[<>&"']/g, c => entities[c])
const paragraphs = s => s.trim().split(/\n\n+/).filter(Boolean)
  .map(p => '<p>' + esc(p).replaceAll('\n', '<br>') + '</p>').join('')
const path = p => '/' + sections[p.category] + '/' + p.slug
const thumb = src => src.replace('.', '-sm.')
const small = src => src.startsWith('/media/') ? thumb(src) : src.replace('.webp', '-xs.webp')
const filterUrl = (category, tag) => '/' + sections[category] + (tag ? '?theme=' + encodeURIComponent(tag) : '')
const art = (data, ...names) => names.map(name => {
  const src = data.art[name]
  const variants = ['/art/fond-facilitation.webp','/art/fond-bd.webp','/art/fond-projet.webp']
  const sizes = variants.includes(src) ? `srcset="${small(src)} 320w, ${src} 700w" sizes="(max-width:760px) 42vw, 37vw"` : ''
  return `<img class="art ${name}" src="${src}" ${sizes} alt="" decoding="async">`
}).join('')

function head(title, description, photo, admin = false) {
  return `<!doctype html><html lang="fr"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:image" content="https://test-v3.louiseplantin.fr${photo}">
    <link rel="icon" href="/crayon.svg" type="image/svg+xml">
    <link rel="preload" href="/fonts/mali.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/site.css">
    ${admin ? '<link rel="stylesheet" href="/admin/editor.css">' : ''}
    <script defer src="/${admin ? 'admin/editor' : 'site'}.js"></script>
    </head>`
}

function header(data, active) {
  return `<a class="skip" href="#contenu">Aller au contenu</a>
  <header>
    <a class="signature" href="/" aria-label="${esc(data.text.name)}, accueil">
      <img src="${data.art.signature}" alt="${esc(data.text.name)}" width="674" height="125">
    </a>
    <button id="menu" aria-expanded="false" aria-controls="navigation">Menu<span></span></button>
    <nav id="navigation" aria-label="Navigation principale">
      ${Object.entries(sections).map(([k,slug]) => `<a href="/${slug}" ${active === k ? 'aria-current="page"' : ''}>
        ${esc(data.text[k])}${art(data,'souligne')}</a>`).join('')}
    </nav>
  </header>`
}

const onward = `<svg class="onward" viewBox="0 0 32 22" fill="none" stroke="currentColor"
  stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2 12Q18 9 29 10M20 3L29 10Q25 13 20 19"/></svg>`

function footer(data, backHome) {
  const { text } = data
  return `<footer>
    ${art(data,'crayon-corail')}
    ${backHome ? `<a href="/">Retour à l’accueil ${onward}</a>`
      : `<a href="/contact">Parlons de votre projet ${onward}</a>`}
    <a class="email" href="mailto:${esc(text.email)}">${esc(text.email)}</a>
  </footer>`
}

function home(data) {
  const { text, art: images } = data
  const previews = { facilitation:'elisfa', illustration:'projet-geneste', bd:'perfecto' }
  const entries = Object.entries(previews).map(([category,slug]) => {
    const items = data.projects.filter(p => p.category === category)
    const item = items.find(p => p.slug === slug) || items[0]
    return `<a href="/${sections[category]}">
      ${item ? `<img src="${thumb(item.cover)}" alt="">` : ''}
      ${esc(text[category])} ${onward}</a>`
  })
  return `<div class="hero">
    <picture><source media="(max-width: 860px)" srcset="${thumb(images.accueil)}">
      <img width="6696" height="2573" fetchpriority="high" src="${images.accueil}" alt="${esc(text.heroAlt)}">
    </picture>
    ${art(data,'boucle','traits','crayon-corail')}
  </div>
  <div class="home-intro">
    <h1>${esc(text.title).replace(/ en images$/, ' <span>en images</span>')}</h1>
    <div class="entries">${entries.join('')}</div>
  </div>`
}

function dimensions(src) {
  const match = /^\/portfolio\/(\d+)\.webp$/.exec(src)
  const image = match && originals[match[1]]
  return image ? `width="${image.width}" height="${image.height}"` : ''
}

function cards(projects, labels = true) {
  return projects.map((p,i) => `<a class="card ${p.category}" href="${path(p)}" ${labels ? '' : 'aria-label="' + esc(p.title) + '"'}>
    <picture><img src="${labels && i === 0 ? p.cover : thumb(p.cover)}" alt="" ${dimensions(p.cover)}
      ${i < 2 && labels ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>
    ${labels ? `<span>${esc(p.title)}</span><small>${esc([p.client || p.place,p.year].filter(Boolean).join(' · '))}</small>` : ''}
  </a>`).join('')
}

function collection(data, c, selected) {
  const all = data.projects.filter(p => p.category === c)
  const tags = [...new Set(all.flatMap(p => p.tags))]
  if (!tags.includes(selected)) selected = ''
  const visible = selected ? all.filter(p => p.tags.includes(selected)) : all
  const [lead, ...details] = data.text[c+'Intro'].trim().split(/\n\n+/)
  return `<div class="collection ${c}">
    ${art(data,c === 'bd' ? 'fond-bd' : 'fond-facilitation')}
    <div class="intro"><h1>${esc(data.text[c])}</h1>${paragraphs(lead)}
      ${details.length ? `<details><summary>Comment ça se passe ?</summary>${paragraphs(details.join('\n\n'))}</details>` : ''}
    </div>
    <div class="collection-tools">
      <span>${visible.length} projet${visible.length > 1 ? 's' : ''}</span>
      ${tags.length ? `<details class="filters" ${selected ? 'open' : ''}>
        <summary><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 7h3m6 0h11M2 17h11m6 0h3"/><circle cx="8" cy="7" r="2.7"/><circle cx="16" cy="17" r="2.7"/></svg> Filtrer par thème</summary>
        <div class="tags">
          ${['',...tags].map(t => `<a href="${filterUrl(c,t)}" ${selected === t ? 'aria-current="true"' : ''}>${esc(t || 'Tout')}</a>`).join('')}
        </div>
      </details>` : ''}
    </div>
    <div class="grid${!selected && visible.length >= 3 ? ' selection' : ''}">${cards(visible)}</div>
  </div>`
}

function project(data, p) {
  const { text, projects } = data
  const bd = p.category === 'bd'
  const images = p.images.filter(src => src !== p.cover)
  const separateCover = bd && images.length > 0
  const coverOnly = bd && !separateCover
  const slides = separateCover ? images : [p.cover, ...images]
  const meta = [p.client,p.place,p.year].filter(Boolean).join(', ')
  const hasDetails = meta || p.tags.length || p.description.trim()
  const solo = coverOnly && !hasDetails
  const others = projects.filter(o => o.category === p.category && o !== p).slice(0, 4)
  const next = p.category === 'facilitation' ? 'bd' : 'facilitation'
  const arrow = (n, label) => `<button type="button" class="arrow" data-step="${n}" aria-label="${label}"></button>`
  const controls = slides.length > 1 ? arrow(-1,'Image précédente') + arrow(1,'Image suivante') : ''
  const alt = esc(p.alt || p.title)
  return `<article class="project ${p.category}">
    <a class="back" href="/${sections[p.category]}">‹ ${esc(text[p.category])}</a>
    <div class="project-feature${solo ? ' solo' : ''}">
      <div class="project-head${separateCover ? ' with-cover' : ''}">
        ${separateCover ? `<a href="${p.cover}"><img class="cover" src="${small(p.cover)}" alt="Couverture · ${alt}"></a>` : ''}
        <div>
          ${solo ? art(data,'crayon-bd') : ''}
          <h1>${esc(p.title)}</h1>
          ${hasDetails ? `<div class="info"><div>
            ${meta ? `<p class="meta">${esc(meta)}</p>` : ''}
            ${p.tags.length ? `<div class="tags">${p.tags.map(t => `<a href="${filterUrl(p.category,t)}">${esc(t)}</a>`).join('')}</div>` : ''}
          </div><div>${paragraphs(p.description)}</div></div>` : ''}
          ${solo ? `<a class="enlarge" href="${p.cover}" aria-haspopup="dialog">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6M10 7v6"/>
            </svg>Agrandir la couverture</a>` : ''}
        </div>
      </div>
      <div class="gallery" aria-label="Images du projet" role="region">
        <div class="stage">
          ${controls}
          <a id="zoom" href="${slides[0]}" aria-label="Agrandir l’image">
            <img src="${slides[0]}" fetchpriority="high" alt="${coverOnly ? 'Couverture · ' : ''}${alt}">
          </a>
          ${bd && slides.length > 1 ? `<a id="facing" href="${slides[1]}" aria-label="Agrandir la page de droite">
            <img src="${slides[1]}" alt="${alt} — 2" loading="lazy"></a>` : ''}
        </div>
        <div class="gallery-tools">
          ${slides.length > 1 ? `<span class="counter" aria-live="polite">1 / ${slides.length}</span>` : ''}
          <button type="button" class="expand" aria-haspopup="dialog">Agrandir <span aria-hidden="true">⤢</span></button>
        </div>
        ${slides.length > 1 ? `
        <div class="thumbs">
          ${slides.map((src,i) => `<a href="${src}" aria-label="Afficher l’image ${i+1}" ${i ? '' : 'aria-current="true"'}>
            <img src="${small(src)}" loading="lazy" fetchpriority="low" alt=""></a>`).join('')}
        </div>` : ''}
        <dialog aria-label="Image agrandie">
          <button type="button" class="close" aria-label="Fermer" autofocus>×</button>
          ${controls}<div class="viewer"><img draggable="false" alt="${alt}"></div>
          <div class="magnification">
            <button type="button" data-scale="-1" aria-label="Réduire">−</button>
            <button type="button" data-scale="0" aria-label="Réinitialiser le zoom">100 %</button>
            <button type="button" data-scale="1" aria-label="Agrandir">+</button>
          </div>
        </dialog>
      </div>
    </div>
    <div class="invitation"><span>${bd ? 'Une histoire à raconter ?' : p.category === 'facilitation' ? 'Vous organisez un événement ?' : 'Une idée à illustrer ?'}</span>
      <a href="/contact">Parlons de votre projet ${onward}</a></div>
    ${others.length ? `<h2><a href="/${sections[p.category]}">${esc(text.more)} · ${esc(text[p.category])}</a></h2>
      <div class="grid related">${cards(others,false)}</div>` : ''}
    <h2><a href="/${sections[next]}">${esc(text.discover)} · ${esc(text[next])}</a></h2>
    <div class="grid discover">${cards(projects.filter(o => o.category === next).slice(0,3),false)}</div>
  </article>`
}

function about(data) {
  const { text } = data
  let bio = paragraphs(text.bio)
  for (const [label,tag] of [['écologie','Écologie'],['enjeux de société','Social'],['lutte contre les discriminations','Social']]) {
    if (data.projects.some(p => p.category === 'facilitation' && p.tags.includes(tag))) {
      bio = bio.replace(label, `<a href="${filterUrl('facilitation',tag)}">${label}</a>`)
    }
  }
  if (text.festival) bio = bio.replace('Le Festival du Feutre',`<a href="${esc(text.festival)}">Le Festival du Feutre</a>`)
  return `<div class="about">
    ${art(data,'fond-biographie','ampoule','bloc','crayon')}
    <img class="portrait" src="${data.art.portrait}" ${data.art.portrait === '/art/portrait.webp' ? 'srcset="/art/portrait-sm.webp 540w, /art/portrait.webp 980w" sizes="(max-width: 760px) 57vw, 23vw"' : ''} alt="${esc(text.name)}" width="410" height="615">
    <div><h1>${esc(text.aboutTitle)}</h1>${paragraphs(text.aboutIntro)}
      <h2>${esc(text.name)}</h2>${bio}</div>
  </div>`
}

function questions(data) {
  return `<div class="faq">
    ${art(data,'fond-faq','question','crayon-long','ampoule-faq','crayon-faq')}
    <h1>${esc(data.text.questions)}</h1>
    ${data.faq.filter(q => q.answer.trim()).map(q => `<details>
      <summary>${esc(q.question)}</summary>
      ${paragraphs(q.answer).replace('votre besoin ici', 'votre besoin <a href="/contact">ici</a>')}
    </details>`).join('')}
  </div>`
}

function contact(data, sent, withForm) {
  const t = data.text
  const email = 'mailto:' + esc(t.email)
  return `<div class="contact">
    <div class="collage">
      <img src="${data.art.contact}" alt="${esc(t.name)}" width="556" height="759">
      ${art(data,'fond-contact','ovale','fleche','hachures','hachures')}
    </div>
    <h1>${esc(t.contactTitle)}</h1>
    <p>${esc(t.contactIntro)} <a href="${email}">${esc(t.email)}</a>${withForm ? ' ' + esc(t.contactForm) : '.'}</p>
    ${withForm ? `<form method="post" action="/contact">
      <label>${esc(t.firstName)}<input name="firstName" required maxlength="100" autocomplete="given-name"></label>
      <label>${esc(t.lastName)}<input name="lastName" required maxlength="100" autocomplete="family-name"></label>
      <label>${esc(t.organization)}<input name="organization" maxlength="200" autocomplete="organization"></label>
      <label>${esc(t.eventDate)}<input name="eventDate" type="date"></label>
      <label class="wide">${esc(t.replyEmail)}<input name="email" type="email" maxlength="254" required autocomplete="email"></label>
      <label class="wide">${esc(t.message)}<textarea name="message" rows="4" required maxlength="5000"></textarea></label>
      <input hidden name="website" autocomplete="off" tabindex="-1">
      <button type="submit">${esc(t.send)}</button>
      <p class="wide" role="status" data-success="${esc(t.sent)}">${sent ? esc(t.sent) : ''}</p>
    </form>` : ''}
    <h2><a href="${esc(t.appointmentUrl) || email + '?subject=' + encodeURIComponent(t.appointment)}">${esc(t.appointment)} ↗</a></h2>
    ${paragraphs(t.appointmentIntro)}
  </div>`
}

export function page(url, data, withForm = true) {
  const parts = url.pathname.replace(/\/$/,'').split('/').slice(1)
  const key = Object.keys(sections).find(k => sections[k] === parts[0])
  const p = parts.length === 2 && data.projects.find(p => p.category === key && p.slug === parts[1])
  let main
  if (p) main = project(data, p)
  else if (!parts.length) main = home(data)
  else if (parts.length === 1) {
    if (categories.includes(key)) main = collection(data, key, url.searchParams.get('theme'))
    if (key === 'about') main = about(data)
    if (key === 'faq') main = questions(data)
    if (key === 'contact') main = contact(data, url.searchParams.get('envoye') === '1', withForm)
  }
  const { text } = data
  const subtitle = main ? p?.title || text[key] || text.title : 'Page introuvable'
  const title = [subtitle,text.name].join(' · ')
  const description = (p?.description || text[key+'Intro'] || text.name + ' — ' + text.title).slice(0,160)
  const body = `${head(title, description, p?.cover || data.art.accueil)}
    <body>${header(data,key)}<main id="contenu" class="${!parts.length ? 'home' : ''}">
    ${main || '<h1>Page introuvable</h1><a href="/">Retour à l’accueil</a>'}
    </main>${footer(data, Boolean(p) || key === 'contact')}</body></html>`
  return { body, status: main ? 200 : 404 }
}

export function adminPage(local) {
  return `${head('Administration · Louise Plantin','Édition du site','/art/signature.webp',true)}
    <body class="admin">
    <header><a href="/" target="_blank" rel="noopener">Voir le site ↗</a>
      ${local ? '<strong>Version locale</strong>' : '<a href="/cdn-cgi/access/logout">Déconnexion</a>'}
      <button id="preview">Aperçu</button><button id="save" disabled>Enregistrer</button>
    </header>
    <div id="status" role="status">Chargement…</div>
    <main><nav aria-label="Administration"></nav><div id="editor"></div></main>
    </body></html>`
}
