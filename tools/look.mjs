// Takes the page as it is seen: phone and desktop, both languages, light and dark, the first view and the whole page, and the printed page.
//   node tools/look.mjs      writes into look/
import { mkdir, writeFile } from 'node:fs/promises'
import { serve, start } from './chrome.mjs'
const root = new URL('..', import.meta.url).pathname, server = await serve({ '/': root + 'site/' }), chrome = await start(root)
await mkdir(root + 'look', { recursive: true })
try {
  const jobs = []
  for (const lang of ['en', 'ar']) for (const dark of [false, true]) for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]]) jobs.push({ lang, dark, name, width, height })
  await Promise.all(jobs.map(async ({ lang, dark, name, width, height }) => {
    const p = await chrome.page({ width, height, scale: name === 'phone' ? 2 : 1.5, dark, calm: true }), file = `${root}look/${name}-${lang}${dark ? '-dark' : ''}`
    await p.go(server.url + (lang === 'ar' ? '/ar/' : '/'), 700)
    await writeFile(file + '-first.png', await p.picture())
    await p.run(`document.querySelectorAll('img').forEach(i => { i.loading = 'eager' }); document.querySelectorAll('h3').forEach(h => h.classList.add('clear')); document.querySelector('nav').style.position = 'static'; Promise.all([...document.images].map(i => i.decode()))`)
    await p.size(width, height, 1) // a picture of the whole page may not be higher than 16,384 points
    await writeFile(file + '.png', await p.picture({ whole: true }))
    if (name === 'desktop' && !dark) await writeFile(`${root}look/print-${lang}.pdf`, await p.pdf())
  }))
} finally { await chrome.close(); server.close() }
