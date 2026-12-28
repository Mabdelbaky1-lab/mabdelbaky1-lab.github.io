// Draws the two pictures for shared links, 1200 x 630, from the texts in site.json.
//   node tools/share.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { start } from './chrome.mjs'
const root = new URL('..', import.meta.url).pathname, data = JSON.parse(await readFile(root + 'site.json', 'utf8')), chrome = await start(root)
await mkdir(root + 'share', { recursive: true })
try {
  for (const lang of ['en', 'ar']) {
    const t = data.page[lang], p = await chrome.page({ width: 1200, height: 630, scale: 1 }), block = s => s.replace('[', '<mark>').replace(']', '</mark>')
    await writeFile(root + 'src/share.tmp.html', `<!DOCTYPE html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><style>
      ${(await readFile(root + 'src/style.css', 'utf8')).replaceAll('url(fonts/', 'url(../fonts/').split(':root{')[0]}
      body{margin:0;width:1200px;height:630px;background:#e8ecee;color:#12181b;padding:64px 72px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between}
      h1{font:800 ${lang === 'ar' ? 112 : 124}px/${lang === 'ar' ? 1.3 : 1} Alyamama;margin:0;letter-spacing:${lang === 'ar' ? 0 : '-.022em'}} mark{display:inline-block;white-space:nowrap;background:#ff6a1f;color:inherit;line-height:${lang === 'ar' ? 1.2 : .98};padding:.09em .1em .02em;margin:0 -.04em}
      p{margin:0;font:400 32px/1.45 Readex} b{font:750 46px/1.3 Alyamama;display:block}</style>
      <p><b><bdi>${t.name}</bdi></b>${t.role}</p><h1>${block(t.question)}</h1><p>${t.share_line}</p>`)
    await p.go('file://' + root + 'src/share.tmp.html', 700)
    const bytes = await p.picture(); await writeFile(`${root}share/share-${lang}.png`, bytes); console.log(`share-${lang}.png`, bytes.length)
  }
} finally { await chrome.close(); await (await import('node:fs/promises')).rm(root + 'src/share.tmp.html', { force: true }) }
