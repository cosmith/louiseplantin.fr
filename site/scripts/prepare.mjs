import { copyFile, mkdir, stat, readdir, unlink } from 'node:fs/promises'
import sharp from 'sharp'
import originals from '../../src/images.json' with { type: 'json' }
import seed from '../content.json' with { type: 'json' }

const out = 'site/public'
await mkdir(out + '/portfolio', { recursive: true })
await mkdir(out + '/fonts', { recursive: true })
const font = 'node_modules/@fontsource/mali/'
await copyFile(font + 'files/mali-latin-600-normal.woff2', out + '/fonts/mali.woff2')
await copyFile(font + 'LICENSE', out + '/fonts/mali-license.txt')

// Les indices correspondent au catalogue d'origine, conservé dans son ordre initial.
const script = await stat(new URL(import.meta.url))
const used = new Set(seed.projects.flatMap(project => [project.cover,...project.images]))
for (const name of await readdir(out + '/portfolio')) {
  const generated = name.match(/^(\d+)(?:-sm|-xs)?\.webp$/)
  if (generated && !used.has('/portfolio/' + generated[1] + '.webp')) {
    await unlink(out + '/portfolio/' + name)
  }
}
for (const [id, item] of originals.entries()) {
  if (!used.has('/portfolio/' + id + '.webp')) continue
  const input = 'public/' + item.src + '@4x.jpg'
  const source = await stat(input)
  for (const [suffix, size] of [['-xs', 330], ['-sm', 680], ['', 2600]]) {
    const target = out + '/portfolio/' + id + suffix + '.webp'
    const result = await stat(target).catch(() => null)
    if (result?.mtimeMs >= Math.max(source.mtimeMs, script.mtimeMs)) continue
    await sharp(input).resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: suffix === '-xs' ? 73 : suffix ? 72 : 89 }).toFile(target)
  }
}
