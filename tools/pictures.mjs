// Takes the pictures of the tools from their own local pages and docs, in both languages, light and dark, as WebP.
//   node tools/pictures.mjs [name …]      without names: all of them
// It reads the project folders beside this one and writes into pictures/ only.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { serve, start, wait } from './chrome.mjs'

const root = new URL('..', import.meta.url).pathname, projects = process.env.PROJECTS || join(root, '..') + '/'
const only = process.argv.slice(2), out = join(root, 'pictures/')
const FOLDERS = { '/slowcolumn/': 'slowcolumn/site/', '/whosedesk/': 'portal/dist/', '/zumala/': 'zumala/dist/', '/tfblink/': 'tfblink/dist/site/', '/grepback/': 'grepback/dist/site/', '/ending/': 'every-ending/dist/', '/handgraft/': 'handgraft/dist/', '/half/': 'half-the-night/dist/',
  '/sofameter-docs/': 'sofameter/docs/', '/fontgraft-docs/': 'fontgraft/docs/pictures/', '/knownfile-docs/': 'knownfile/docs/pictures/', '/bothlists-docs/': 'bothlists/docs/' }

/** The box of some elements together, in the coordinates of the page. */
const box = (...names) => `(() => { const all = ${JSON.stringify(names)}.map(n => document.querySelector(n).getBoundingClientRect())
  const x = Math.min(...all.map(r => r.left)), y = Math.min(...all.map(r => r.top)), right = Math.max(...all.map(r => r.right)), low = Math.max(...all.map(r => r.bottom))
  return { x, y: y + scrollY, width: right - x, height: low - y } })()`

/** One recipe for each tool: the address, the width of the window, and what is cut out. */
const RECIPES = {
  // The picture that Every Spelling makes of a name, without the line with its address. It has one look for light and dark.
  spelling: { width: 1080, high: 1080, scale: 0.7, quality: 40, file: l => `every-spelling/dist/${l === 'ar' ? '' : 'en/'}index.html`, async cut(p) {
    await p.run(`drawPicture().then(() => { const s = makePicture({ shape: 'square', ink: 'blue', maps: name.maps, paths: name.paths, ways: name.ways, best: name.best, sure: sureOf(name.maps) }); s.style.cssText = 'display:block;width:1080px;height:1080px;max-width:none'; document.body.replaceChildren(s); document.body.style.cssText = 'margin:0;padding:0;max-width:none'; scrollTo(0, 0) })`)
    return { x: 36, y: 50, width: 1008, height: 900 } } },
  slowcolumn: { dark: true, width: 480, quality: 56, at: l => l === 'ar' ? 'slowcolumn/ar/' : 'slowcolumn/', async cut(p) {
    await p.run(`[...document.querySelectorAll('button')].find(b => /example|مثال/i.test(b.innerText)).click()`); await wait(2200)
    await p.run(`{ const h = document.querySelector('.first h1'); for (const e of document.querySelectorAll('.first p, .first button, .over, .answer p, .answer .line')) if (!h.contains(e)) e.style.setProperty('display', 'none', 'important') }`)
    const h = await p.run(box('.first h1')), b = await p.run(box('.picture .sheet .cols')); return { x: 0, y: h.y - 16, width: 480, height: b.y + b.height - h.y + 16 } } },
  zumala: { width: 480, at: l => `zumala/?lang=${l}`, async cut(p) {
    const b = await p.run(`(() => { const find = t => [...document.querySelectorAll('main *, body *')].filter(e => e.childElementCount === 0 && t.test(e.textContent)).pop().getBoundingClientRect()
      const top = Math.min(...[...document.images, ...document.querySelectorAll('canvas,svg')].map(i => i.getBoundingClientRect()).filter(r => r.height > 100 && r.top > 150).map(r => r.top)); return { top, low: find(/^(Ziad Al-Farran|زياد الفران)$/).bottom } })()`)
    return { x: 0, y: b.top - 14, width: 480, height: b.low - b.top + 42 } } },
  whosedesk: { width: 900, scale: 1.05, quality: 50, at: l => `whosedesk/index.html?lang=${l}`, async cut(p) {
    await p.run(`[...document.querySelectorAll('button')].find(b => /^(Send|إرسال|أرسل)/.test(b.innerText.trim())).click()`); await wait(1500)
    const h = await p.run(box('#title')), d = await p.run(box('#desks')); return { x: d.x - 14, y: h.y - 14, width: d.width + 28, height: d.y + d.height - h.y + 28 } } },
  tfblink: { dark: true, width: 480, at: l => `tfblink/?lang=${l}`, async cut(p) { const b = await p.run(box('figure .wires')); return { x: 0, y: b.y + 4, width: 480, height: 46 * 7 + 8 } } },
  grepback: { dark: true, width: 480, at: l => l === 'ar' ? 'grepback/ar/' : 'grepback/', async cut(p) {
    return p.run(`(() => { const all = [...document.querySelectorAll('img,svg,canvas')].map(e => e.getBoundingClientRect()).filter(r => r.width > 300); const r = all[1]; return { x: r.left, y: r.top + scrollY, width: r.width, height: r.height } })()`) } },
  ending: { dark: true, width: 860, scale: 1.25, quality: 58, at: l => `ending/${l === 'ar' ? 'ar/' : ''}?club=liverpool&league=champions`, async cut(p) {
    await p.run(`for (const e of document.querySelectorAll('#hint, #ending, .first .also, #source, #cheering, #cheerRest')) e.style.setProperty('display', 'none', 'important'); document.querySelector('.first .left').style.gridColumn = '1 / -1'`); await wait(300)
    const s = await p.run(box('#say')), l = await p.run(box('#ladder .key')); return { x: 0, y: s.y - 12, width: 860, height: l.y + l.height - s.y + 30 } } },
  handgraft: { dark: true, width: 480, high: 708, at: l => l === 'ar' ? 'handgraft/ar/' : 'handgraft/', async cut(p) {
    await p.run(`for (const e of document.querySelectorAll('.say, .stagebar, .caret, #blank')) e.style.setProperty('visibility', 'hidden', 'important')`)
    const s = await p.run(box('#stage')), top = await p.run('stage.base + Ink.bounds(stage.row).y0 * stage.size / 1000 - 24'); return { x: s.x, y: s.y + top, width: s.width, height: s.height - top } } },
  half: { dark: true, width: 480, scale: 1.7, quality: 50, at: l => l === 'ar' ? 'half/ar/' : 'half/', async cut(p) {
    await p.run(`document.querySelector('#cake .go').click()`); await wait(300)
    for (let i = 0; i < 240 && await p.run(`cake.mode`) !== 'end'; i++) { await p.run(`document.querySelector('#cake .ctl .s')?.click()`); await wait(250) }
    await p.run(`for (const e of document.querySelectorAll('.top, #cake .told, #cake .rail, #cake .film, #cake .keep, #cake .true, #cake .back')) e.style.setProperty('display', 'none', 'important'); document.querySelector('#cake .say').style.minHeight = 0`); await wait(300)
    const m = await p.run(box('#cake .minute')), s = await p.run(box('#cake .stills')); return { x: 0, y: m.y - 30, width: 480, height: s.y + s.height - m.y + 48 } } },
  sofameter: { width: 1380, scale: 0.55, quality: 48, picture: l => `sofameter-docs/gets-in${l === 'ar' ? '-ar' : ''}.webp`, part: l => l === 'ar' ? [20, 134, 1400, 1270] : [985, 134, 1400, 1270] },
  bothlists: { width: 2500, scale: 0.45, quality: 74, picture: l => `bothlists-docs/picture-${l}.webp`, part: l => l === 'ar' ? [44, 712, 2312, 830] : [44, 690, 2312, 830] },
  knownfile: { width: 2300, scale: 0.5, quality: 72, picture: l => `knownfile-docs/known-${l}.png`, part: () => [88, 174, 2064, 1054] },
  fontgraft: { width: 2400, scale: 0.5, quality: 80, picture: l => `fontgraft-docs/line-${l}.png`, part: () => [90, 380, 2220, 350] },
  // The film of Photo Finish: with less motion it stands still at the finish. Its words are English, so both languages have the same picture. The small lines under it are left out.
  finish: { dark: true, width: 600, scale: 1.76, quality: 50, file: () => 'photo-finish/docs/close.svg', async cut(p) {
    await p.run(`document.querySelector('rect').removeAttribute('rx'); for (const e of document.querySelectorAll('svg > g')) if (e.getBoundingClientRect().top > 368) e.style.visibility = 'hidden'`); return { x: 0, y: 0, width: 600, height: 384 } } },
}

const server = await serve(Object.fromEntries(Object.entries(FOLDERS).map(([k, v]) => [k, projects + v]))), chrome = await start(root)
await mkdir(out, { recursive: true })
try {
  const jobs = []
  for (const [name, r] of Object.entries(RECIPES)) if (!only.length || only.includes(name))
    for (const lang of ['en', 'ar']) for (const dark of r.dark ? [false, true] : [false]) jobs.push([name, r, lang, dark])
  await Promise.all(jobs.map(async ([name, r, lang, dark]) => {
    const p = await chrome.page({ width: r.width, height: r.high || 1000, scale: r.scale || 2.2, dark, calm: true }); let clip
    if (r.picture) {
      await p.go(server.url + '/nothing', 0); const [x, y, width, height] = r.part(lang)
      await p.run(`document.body.style.margin = 0; document.body.innerHTML = '<img src="/${r.picture(lang)}" style="display:block">'; document.images[0].decode()`); clip = { x, y, width, height }
    } else { await p.go(r.file ? 'file://' + projects + r.file(lang) : server.url + '/' + r.at(lang), 3500); clip = await r.cut(p, lang); await wait(300) }
    const file = `${name}-${lang}${dark ? '-dark' : ''}.webp`, bytes = await p.picture({ clip, format: 'webp', quality: r.quality || 72 })
    await writeFile(out + file, bytes); console.log(file, Math.round(clip.width), 'x', Math.round(clip.height), bytes.length)
  }))
} finally { await chrome.close(); server.close() }
