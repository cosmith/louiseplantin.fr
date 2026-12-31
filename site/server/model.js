import seed from '../content.json' with { type: 'json' }

export const sections = {
  facilitation: 'facilitation-graphique', bd: 'bande-dessinee', illustration: 'illustration',
  about: 'a-propos', faq: 'faq', contact: 'contact',
}
export const categories = ['facilitation', 'bd', 'illustration']
export const mediaPath = /^\/media\/[a-f0-9-]{36}\.(webp|png|jpg)$/
const builtIn = new Set(seed.projects.flatMap(p => [p.cover, ...p.images]))
const image = value => typeof value === 'string' && (mediaPath.test(value) || builtIn.has(value))
const string = (s, max = 200) => typeof s === 'string' && s.length <= max
const required = (s, max) => string(s, max) && s.trim() !== ''
const shape = (obj, template) => obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).length === Object.keys(template).length
  && Object.keys(template).every(key => Object.hasOwn(obj, key))
export const email = s => string(s, 254) && /^[^\s<>"?&#@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)
function link(s) {
  if (s === '') return true
  if (!string(s, 1500) || !URL.canParse(s)) return false
  const url = new URL(s)
  return url.protocol === 'https:' && !url.username && !url.password
}

export function validContent(data) {
  if (!shape(data, seed)) return false
  const { text, art, projects, faq } = data
  if (!shape(text, seed.text) || !shape(art, seed.art)
    || !Object.entries(art).every(([key,src]) => src === seed.art[key] || (string(src) && mediaPath.test(src)))) return false
  if (!Object.values(text).every(v => string(v, 12000)) ||
    !['name', 'title', 'questions', 'aboutTitle', 'contactTitle', 'appointment', 'send', 'sent', 'more', 'discover',
      'firstName','lastName','organization','eventDate','replyEmail','message', ...Object.keys(sections)].every(k => required(text[k])) ||
    !email(text.email) || !link(text.festival) || !link(text.appointmentUrl)) return false
  if (!Array.isArray(faq) || faq.length > 150 || !faq.every(q => shape(q, seed.faq[0]) &&
    required(q.question, 500) && string(q.answer, 12000))) return false
  const slugs = new Set()
  return Array.isArray(projects) && projects.length <= 500 && projects.every(p => {
    if (!shape(p, seed.projects[0]) || !required(p.slug, 90) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)
      || slugs.has(p.slug)) return false
    slugs.add(p.slug)
    return categories.includes(p.category) && required(p.title) && string(p.place) && string(p.client)
      && string(p.alt, 500) && string(p.year, 30) && string(p.description, 12000) && image(p.cover)
      && Array.isArray(p.images) && p.images.length <= 60 && p.images.every(image)
      && Array.isArray(p.tags) && p.tags.length <= 30 && p.tags.every(t => required(t, 45))
  })
}

export function validMessage(m) {
  if (!m || !required(m.firstName, 100) || !required(m.lastName, 100) || !email(m.email)
    || !required(m.message, 5000) || !string(m.organization) || !string(m.eventDate, 10)) return false
  if (!m.eventDate) return true
  return /^\d{4}-\d\d-\d\d$/.test(m.eventDate) && Number.isFinite(Date.parse(m.eventDate))
    && new Date(m.eventDate).toISOString().startsWith(m.eventDate)
}

export async function readSite(db) {
  if (!db) return { revision: 0, data: seed }
  const { revision, content } = await db.prepare('SELECT revision, content FROM site WHERE id=1').first()
  return { revision, data: content ? JSON.parse(content) : seed }
}
