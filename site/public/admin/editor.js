const editor = document.querySelector('#editor')
const nav = document.querySelector('nav')
const save = document.querySelector('#save')
const preview = document.querySelector('#preview')
const statusLine = document.querySelector('#status')
const sections = { facilitation:'facilitation-graphique', bd:'bande-dessinee', illustration:'illustration', about:'a-propos', faq:'faq', contact:'contact' }
const forms = {
  home: { name:'Nom', title:'Titre de l’accueil', heroAlt:'Description de la photo' },
  navigation: { facilitation:'Facilitation', bd:'Bande dessinée', illustration:'Illustration', about:'À propos',
    faq:'FAQ', contact:'Contact', more:'Liens vers les autres projets', discover:'Lien de découverte' },
  categories: { facilitationIntro:'Facilitation graphique', bdIntro:'Bande dessinée', illustrationIntro:'Illustration' },
  about: { aboutTitle:'Titre', aboutIntro:'Introduction', bio:'Biographie', festival:'Adresse du Festival du Feutre' },
  contact: { contactTitle:'Titre', contactIntro:'Avant l’adresse email', email:'Adresse email',
    contactForm:'Après l’adresse email', firstName:'Champ prénom', lastName:'Champ nom', organization:'Champ entreprise',
    eventDate:'Champ date',replyEmail:'Champ email', message:'Champ message',
    send:'Bouton d’envoi', sent:'Confirmation de réception', appointment:'Titre du rendez-vous',
    appointmentIntro:'Présentation du rendez-vous', appointmentUrl:'Lien de réservation (vide pour utiliser l’email)' },
  faq: { questions:'Titre de la FAQ' },
}
const tabs = { home:'Accueil', navigation:'Navigation', categories:'Rubriques', projects:'Projets', about:'À propos',
  faq:'FAQ', contact:'Contact', art:'Images et décors', messages:'Messages' }
const pictures = { home:['signature','accueil'], about:['portrait'], contact:['contact'] }
let data, revision, current = 'home', selected, dirty = false, uploads = 0

function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (cls) node.className = cls
  return node
}
function button(label, fn, cls) {
  const btn = el('button',label,cls)
  btn.type = 'button'
  btn.onclick = fn
  return btn
}
function changed() {
  dirty = true
  save.disabled = uploads > 0
  statusLine.textContent = 'Modifications non enregistrées'
}
function report(err) {
  statusLine.textContent = err.message || 'Impossible de terminer cette action.'
}
async function request(path, options) {
  const result = await fetch('/admin/' + path, options)
  if (!result.headers.get('content-type')?.includes('application/json')) throw Error('Veuillez vous reconnecter.')
  const body = await result.json()
  if (!result.ok) throw Error(body.error)
  return body
}

function field(obj, key, title, multi = false, onChange) {
  const label = el('label',title)
  const input = el(multi ? 'textarea' : 'input')
  if (multi) input.rows = key === 'bio' ? 13 : 5
  input.name = key
  input.value = key === 'tags' ? obj[key].join(', ') : obj[key]
  input.oninput = () => {
    obj[key] = key === 'tags' ? [...new Set(input.value.split(',').map(s => s.trim()).filter(Boolean))] : input.value
    onChange?.(input.value)
    changed()
  }
  label.append(input)
  return label
}

async function compress(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 25_000_000) {
    throw Error('Choisissez un JPEG, PNG ou WebP de moins de 25 Mo.')
  }
  const image = await createImageBitmap(file)
  const canvas = el('canvas')
  const form = new FormData()
  try {
    for (const [field,width,quality,max] of [['image',2600,.87,3_000_000],['preview',720,.75,590_000]]) {
      const ratio = Math.min(1, width / Math.max(image.width,image.height))
      canvas.width = Math.max(1,Math.round(image.width * ratio))
      canvas.height = Math.max(1,Math.round(image.height * ratio))
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/webp',quality))
      if (!blob || blob.size > max) throw Error('L’image reste trop lourde après compression. Choisissez un fichier plus petit.')
      form.append(field,blob)
    }
  } finally { image.close() }
  return form
}

function uploader(title, assign, multiple = false) {
  const label = el('label',title,'upload')
  const file = el('input')
  file.type = 'file'
  file.accept = 'image/jpeg,image/png,image/webp'
  file.multiple = multiple
  file.onchange = async () => {
    uploads++
    save.disabled = preview.disabled = true
    editor.inert = nav.inert = true
    statusLine.textContent = 'Optimisation des images…'
    try {
      const paths = []
      for (const f of file.files) {
        const response = await request('image', {method:'POST',body:await compress(f)})
        paths.push(response.src)
      }
      if (paths.length) {
        assign(multiple ? paths : paths[0])
        changed()
        render()
      }
    } catch (e) { report(e) }
    finally {
      uploads--
      save.disabled = !dirty
      preview.disabled = editor.inert = nav.inert = false
    }
  }
  label.append(file)
  return label
}
function imageEditor(obj, key, title) {
  const box = el('div',undefined,'image-editor')
  if (obj[key]) {
    const img = el('img')
    img.alt = ''
    img.loading = 'lazy'
    img.src = obj[key]
    box.append(img)
  }
  box.append(uploader(title, src => { obj[key] = src }))
  return box
}

function actions(list, index, name, onRemove) {
  const row = el('div',undefined,'actions')
  for (const [direction, label] of [[-1,'Monter'],[1,'Descendre']]) {
    const target = index + direction
    if (target < 0 || target >= list.length) continue
    row.append(button(label, () => {
      const [item] = list.splice(index,1)
      list.splice(target,0,item)
      changed()
      render()
    }, 'secondary'))
  }
  row.append(button('Retirer', () => {
    if (!confirm('Retirer « ' + name + ' » du site ? La modification prendra effet à l’enregistrement.')) return
    list.splice(index,1)
    onRemove?.()
    changed()
    render()
  },'remove'))
  return row
}
function questions() {
  editor.append(el('p','Une question sans réponse reste masquée sur le site.'))
  editor.append(button('Ajouter une question', () => {
    data.faq.unshift({ question:'',answer:'' })
    changed()
    render()
    editor.querySelector('details').open = true
    editor.querySelector('[name=question]').focus()
  }))
  data.faq.forEach((q,i) => {
    const box = el('details')
    const summary = el('summary',(q.question || 'Nouvelle question') + (q.answer.trim() ? '' : ' · Masquée'))
    function update() { summary.textContent = q.question + (q.answer.trim() ? '' : ' · Masquée') }
    box.append(summary, field(q,'question','Question',false,update), field(q,'answer','Réponse',true,update),
      actions(data.faq,i,q.question))
    editor.append(box)
  })
}

function identifier(title) {
  return title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'-').slice(0,90).replace(/^-|-$/g,'')
}
function projects() {
  const list = data.projects
  editor.append(button('Ajouter un projet', () => {
    selected = { category:'facilitation', slug:'', title:'', client:'', place:'', year:'', description:'', tags:[], cover:'', images:[], alt:'' }
    list.unshift(selected)
    changed()
    render()
    editor.querySelector('[name=title]').focus()
  }))
  if (!list.includes(selected)) selected = list[0]
  if (!selected) return
  const p = selected
  const select = el('select')
  for (const [i,item] of list.entries()) {
    select.append(new Option((item.title || 'Nouveau projet') + ' · ' + data.text[item.category],String(i),false,item === p))
  }
  select.setAttribute('aria-label','Projet à modifier')
  select.onchange = () => { selected = list[select.value]; render() }
  const category = el('select')
  for (const key of ['facilitation','bd','illustration']) {
    category.append(new Option(data.text[key],key,false,p.category === key))
  }
  category.setAttribute('aria-label','Rubrique')
  category.onchange = () => { p.category = category.value; changed() }
  const slug = field(p,'slug','Adresse de la fiche (lettres minuscules, chiffres et tirets)')
  const auto = !p.slug
  const title = field(p,'title','Titre du projet',false,value => {
    if (auto) slug.querySelector('input').value = p.slug = identifier(value)
    select.selectedOptions[0].text = value + ' · ' + data.text[p.category]
  })
  const pair = el('div',undefined,'pair')
  pair.append(field(p,'client','Client'),field(p,'place','Lieu'),field(p,'year','Année'),field(p,'tags','Thèmes séparés par des virgules'))
  editor.append(select,category,title,slug,pair,field(p,'description','Description',true),
    field(p,'alt','Description de l’image pour les lecteurs d’écran'),
    imageEditor(p,'cover','Image de couverture'),el('h2','Galerie'),
    uploader('Ajouter une ou plusieurs images', sources => p.images.push(...sources),true))
  p.images.forEach((src,i) => {
    const box = imageEditor(p.images,i,'Remplacer l’image ' + (i+1))
    box.append(actions(p.images,i,'image '+(i+1)))
    editor.append(box)
  })
  editor.append(el('h2','Ordre du projet'),actions(list,list.indexOf(p),p.title,()=>{ selected = null }))
}

async function messages() {
  const container = el('div')
  editor.append(container)
  try {
    const items = await request('messages')
    if (!items.length) container.append(el('p','Aucun message.'))
    for (const item of items) {
      const box = el('article')
      const reply = el('a',item.email)
      reply.href = 'mailto:' + item.email
      box.append(el('h2',item.firstName + ' ' + item.lastName),reply,
        el('p',[item.organization,item.eventDate].filter(Boolean).join(' · ')),el('p',item.message),
        el('small',item.sent + ' UTC'),button('Supprimer',async () => {
          if (!confirm('Supprimer définitivement ce message ?')) return
          try { await request('messages/'+item.id,{method:'DELETE'}); render() } catch (e) { report(e) }
        },'remove'))
      container.append(box)
    }
  } catch (e) { report(e) }
}

function render() {
  editor.replaceChildren(el('h1',tabs[current]))
  for (const btn of nav.children) btn.setAttribute('aria-pressed',String(btn.dataset.key === current))
  for (const [key,label] of Object.entries(forms[current] || {})) {
    editor.append(field(data.text,key,label,key.endsWith('Intro') || ['title','bio','contactForm'].includes(key)))
  }
  const artKeys = current === 'art' ? Object.keys(data.art) : pictures[current] || []
  for (const key of artKeys) editor.append(imageEditor(data.art,key,key.replaceAll('-',' ')))
  if (current === 'projects') projects()
  if (current === 'faq') questions()
  if (current === 'messages') messages()
  preview.disabled = current === 'messages'
}

function validate() {
  const seen = new Set()
  for (const p of data.projects) {
    if (!p.title.trim() || !p.cover || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug) || seen.has(p.slug)) {
      selected = p
      current = 'projects'
      render()
      statusLine.textContent = 'Vérifiez le titre, la couverture et l’adresse unique de ce projet.'
      return false
    }
    seen.add(p.slug)
  }
  return true
}

async function init() {
  preview.disabled = true
  const site = await request('content')
  revision = site.revision
  data = site.data
  for (const [key, label] of Object.entries(tabs)) {
    const btn = button(label, () => { current = key; render(); window.scrollTo(0,0) })
    btn.dataset.key = key
    nav.append(btn)
  }
  render()
  statusLine.textContent = ''
  save.onclick = async () => {
    if (!validate()) return
    save.disabled = editor.inert = nav.inert = true
    try {
      const result = await request('content', {
        method:'PUT', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({revision,data}),
      })
      revision = result.revision
      dirty = false
      statusLine.textContent = 'Modifications enregistrées.'
    } catch (e) { report(e) }
    finally {
      editor.inert = nav.inert = false
      save.disabled = !dirty
    }
  }
  preview.onclick = () => {
    if (!validate()) return
    const form = el('form')
    form.method = 'post'
    form.action = '/admin/preview'
    form.target = '_blank'
    form.rel = 'noopener'
    let path = '/' + (sections[current] || '')
    if (current === 'projects' && selected) path = '/' + sections[selected.category] + '/' + selected.slug
    if (current === 'categories') path = '/facilitation-graphique'
    for (const [name,value] of Object.entries({draft:JSON.stringify(data),path})) {
      const input = el('input')
      Object.assign(input,{type:'hidden',name,value})
      form.append(input)
    }
    document.body.append(form)
    form.submit()
    form.remove()
  }
  window.addEventListener('beforeunload',event=>{
    if (dirty || uploads) { event.preventDefault(); event.returnValue = true }
  })
}
init().catch(report)
