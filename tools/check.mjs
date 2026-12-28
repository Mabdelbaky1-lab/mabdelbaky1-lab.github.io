// Goes through the finished page in Chrome, in both languages, and says what is wrong.
//   node tools/check.mjs      ends with 1 when something is wrong
import { execFileSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { serve, start, wait } from './chrome.mjs'

const root = new URL('..', import.meta.url).pathname, site = root + 'site/', data = JSON.parse(await readFile(root + 'site.json', 'utf8'))
let bad = 0
const check = (right, what, more = '') => { if (!right) bad++; console.log(right ? 'ok   ' : 'WRONG', what, more) }

/** Every text whose contrast is below AA against the colour behind it. Text over a picture is not on this page. */
const FAINT = `(() => {
  const rgb = c => { const m = c.match(/[\\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m }
  const light = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
  const found = []; let least = 99
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !e.checkVisibility() || e.closest('.unseen,.skip')) continue
    const s = getComputedStyle(e); let back = null
    for (let p = e; p && !back; p = p.parentElement) {
      const q = getComputedStyle(p), c = rgb(q.backgroundColor)
      if (p.matches('mark') && q.backgroundImage !== 'none' && /^(auto|100%)( 100%)?$/.test(q.backgroundSize)) back = rgb(getComputedStyle(document.documentElement).getPropertyValue('--block').replace(/#(..)(..)(..)/, (_, a, b, c) => 'rgb(' + [a, b, c].map(x => parseInt(x, 16)) + ')'))
      else if (c[3]) back = c
    }
    const a = light(rgb(s.color).slice(0, 3)), b = light(back.slice(0, 3)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), size = parseFloat(s.fontSize)
    least = Math.min(least, k); if (k < (size >= 24 || size >= 18.66 && s.fontWeight >= 700 ? 3 : 4.5)) found.push(k.toFixed(2) + ' ' + e.textContent.trim().slice(0, 30))
  }
  return { found, least: least.toFixed(2) } })()`

// A copy in which the e-mail and LinkedIn are switched on, with an invented address
const copy = await mkdtemp(root + 'profile-trial-'), mail = 'some.body' + String.fromCharCode(64) + 'example.com'
for (const d of ['build.py', 'src', 'fonts', 'pictures', 'share']) await cp(root + d, copy + '/' + d, { recursive: true })
const changed = structuredClone(data)
for (const w of changed.reach) if (w.kind === 'email') Object.assign(w, { on: true, user: 'some.body', host: 'example.com' }); else if (w.kind === 'linkedin') Object.assign(w, { on: true, href: 'https://www.linkedin.com/in/example', shown: 'linkedin.com/in/example' })
await writeFile(copy + '/site.json', JSON.stringify(changed)); execFileSync('/usr/bin/python3', ['-I', copy + '/build.py'])

const server = await serve({ '/': site }), trial = await serve({ '/': copy + '/site/' }), chrome = await start(root)
try {
  for (const lang of ['en', 'ar']) {
    const url = server.url + (lang === 'en' ? '/' : '/ar/')
    console.log('\n' + lang)

    // Width: nothing sticks out, in ten widths
    { const p = await chrome.page({ scale: 1, calm: true }); await p.go(url); const out = []
      for (const w of [320, 344, 360, 375, 390, 430, 600, 768, 992, 1024, 1280, 1440]) {
        await p.size(w, 800); await wait(60)
        await p.run(`document.querySelectorAll('.fold').forEach(a => a.classList.add('open'))`)
        const r = await p.run(`(() => { const w = innerWidth, bad = [...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && !e.closest('.unseen,.skip')).filter(e => { const r = e.getBoundingClientRect(); return r.right > w + 1 || r.left < -1 }).map(e => e.tagName + '.' + e.className)
          const drawn = [...document.querySelectorAll('.drawn')].filter(d => d.scrollWidth > d.clientWidth).map(d => d.className); return [...(document.documentElement.scrollWidth > w ? ['page'] : []), ...bad, ...drawn] })()`)
        if (r.length) out.push(w + ': ' + r.slice(0, 4))
      }
      check(!out.length, 'nothing sticks out from 320 to 1440 px', out.join(' | '))
      check(!p.problems.length, 'no error in the console, no break of the security policy', p.problems.join(' | ')) }

    // Contrast
    for (const dark of [false, true]) for (const width of [390, 1440]) {
      const p = await chrome.page({ width, dark, scale: 1, calm: true }); await p.go(url)
      await p.run(`document.querySelectorAll('h3').forEach(h => h.classList.add('clear')); document.querySelectorAll('.fold').forEach(a => a.classList.add('open'))`)
      await wait(700); const r = await p.run(FAINT); check(!r.found.length, `contrast at least AA, ${dark ? 'dark' : 'light'}, ${width} px`, `least ${r.least} ${r.found.join(' | ')}`)
    }

    // Weight and requests: what is loaded before anybody scrolls, on a phone and on a computer, and what comes in all
    for (const [name, width, height, dark] of [['phone', 390, 844, false], ['phone, dark', 390, 844, true], ['computer', 1440, 900, false], ['computer, dark', 1440, 900, true]]) {
      const p = await chrome.page({ width, height, dark, touch: width < 500 }); await p.go(url, 900)
      const sum = () => [...p.sizes.values()].reduce((a, b) => a + b.bytes, 0), first = sum()
      check(first < 250_000, `first view on a ${name} below 250 KB`, `${first} bytes, ${p.sizes.size} files, not compressed`)
      if (dark) continue
      const long = await p.run('document.documentElement.scrollHeight')
      await p.run(`document.querySelectorAll('.fold').forEach(a => a.classList.add('open'))`)
      for (let y = 0; y < long * 1.6; y += 700) { await p.run(`scrollTo(0, ${y})`); await wait(50) } await wait(400)
      check(sum() < 1_500_000, 'the whole page read to its end below 1.5 MB', `${sum()} bytes, ${p.sizes.size} files; ${long} px long`)
      check(await p.run(`[...document.images].every(i => i.complete && i.naturalWidth)`), 'every picture arrives')
      check(p.asked.every(u => u.startsWith(server.url) || u.startsWith('data:')), 'no request to another server')
      check(await p.run(`document.cookie === '' && localStorage.length === 0 && sessionStorage.length === 0`), 'no cookie, nothing stored')
      if (width > 500) continue
      const small = await p.run(`[...document.querySelectorAll('a,button,input')].filter(e => e.checkVisibility() && !e.closest('.skip') && getComputedStyle(e).display !== 'inline' && e.getBoundingClientRect().height < 40).map(e => e.textContent.slice(0, 20) + Math.round(e.getBoundingClientRect().height))`)
      check(!small.length, 'things to tap are at least 40 px high', small.join(' | '))
      await p.run('scrollTo(0, 0)'); await wait(60)
      const seen = await p.run(`[...document.querySelectorAll('.facts li, .ways a, h1, nav li:nth-child(-n+2)')].slice(0, 8).every(e => e.getBoundingClientRect().bottom < innerHeight)`)
      check(seen, 'who, the three facts, the question and two sentences stand in the first view') }

    // The number to try
    { const p = await chrome.page({ calm: true }); await p.go(url); const w = data.page[lang].vat_words
      const type = v => p.run(`(() => { const i = document.querySelector('#vat input'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); return document.getElementById('vat-verdict').textContent })()`)
      const press = () => p.run(`(document.querySelector('#vat button').click(), document.getElementById('vat-verdict').textContent)`)
      let right = await press() === w.matches; for (let i = 0; i < 60; i++) right = right && await press() === w.check_digit && await press() === w.matches
      check(right, 'the button: 60 random wrong digits, each noticed')
      check(await type('٣٠٠٠٠٠٦٩٩٦٠٠٠٠٣') === w.matches && await type('3000') === w.length.replace('{n}', 4) && await type('400000699600003') === w.start_end && await type('399999999900003') === w.sample, 'the number: Arabic digits, too short, wrong beginning, sample') }

    // Keyboard, and folded answers on a phone
    { const p = await chrome.page({ calm: true }); await p.go(url); await p.key('Tab')
      check(await p.run(`document.activeElement.className === 'skip'`), 'the first press of Tab offers the way past the list')
      const seen = new Set(); for (let i = 0; i < 70; i++) { await p.key('Tab'); seen.add(await p.run(`(() => { const e = document.activeElement; return e.tagName + (e.id || e.href || e.textContent.slice(0, 20)) })()`)) }
      const all = await p.run(`[...document.querySelectorAll('a,button,input')].filter(e => e.checkVisibility()).length`); check(seen.size >= all - 12, 'Tab reaches everything', `${seen.size} different places, ${all} on the page (links that are there twice count once)`)
      await p.run(`document.querySelector('#aws-update button').focus()`); await p.key('Enter'); check(await p.run(`document.querySelector('#aws-update button').getAttribute('aria-expanded') === 'true' && document.querySelector('#aws-update .answer').checkVisibility()`), 'Enter opens a folded answer')
      await p.run(`document.querySelector('nav a[href="#lost-word"]').click()`); await wait(200)
      check(await p.run(`document.querySelector('#lost-word .answer').checkVisibility() && Math.abs(document.querySelector('#lost-word').getBoundingClientRect().top) < 5`), 'a tap on a sentence opens its answer and goes there') }

    // Without the script, and with an address that names an answer
    { const p = await chrome.page({ script: false }); await p.go(url)
      const doc = await p.say('DOM.getDocument', { depth: -1 }), box = async s => { const { nodeId } = await p.say('DOM.querySelector', { nodeId: doc.root.nodeId, selector: s }); try { return (await p.say('DOM.getBoxModel', { nodeId })).model.height > 5 } catch { return false } }
      check(await box('#aws-update .answer') && await box('#aws-update img') && await box('#vat-verdict') && !await box('.needs-script'), 'without JavaScript every answer is there')
      const q = await chrome.page({ calm: true }); await q.go(url + '#new-packages'); check(await q.run(`document.querySelector('#new-packages .answer').checkVisibility()`), 'an address with #new-packages opens that answer') }

    // Structure, words, print
    { const p = await chrome.page({ width: 1440, height: 900, scale: 1, calm: true }); await p.go(url)
      const r = await p.run(`({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: document.querySelectorAll('h1').length, order: [...document.querySelectorAll('h1,h2,h3')].map(h => +h.tagName[1]).every((n, i, a) => !i || n <= a[i - 1] + 1), alts: [...document.images].every(i => i.alt.length > 30), names: [...document.querySelectorAll('a,button,input')].every(e => (e.textContent || e.labels?.length || e.getAttribute('aria-labelledby'))), ids: (a => new Set(a).size === a.length)([...document.querySelectorAll('[id]')].map(e => e.id)), text: document.body.innerText })`)
      check(r.lang === lang && r.dir === (lang === 'ar' ? 'rtl' : 'ltr') && r.h1 === 1 && r.order && r.alts && r.names && r.ids, 'language, direction, headings, texts for pictures, names, ids')
      const never = /passionate|innovative|cutting-edge|leverage|seamless|solutions-driven|crafted|\p{Extended_Pictographic}/iu; check(!never.test(r.text), 'none of the forbidden words, no emoji')
      check((r.text.match(/\bAI\b|الذكاء الاصطناعي/g) || []).length === 1, 'exactly one line about AI')
      const pdf = await p.pdf(); check((pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length === 1, 'printed: one page') }

    // The prepared places, with an invented address: straight from the first view, whole in the page, in two parts in the file
    { const place = trial.url + (lang === 'en' ? '/' : '/ar/'), p = await chrome.page({ calm: true }); await p.go(place)
      const r = await p.run(`({ first: document.querySelector('.ways a[data-user]').href, end: document.querySelector('#reach a[data-user]').href, text: document.querySelector('.mail').textContent, whole: document.documentElement.scrollWidth <= innerWidth })`)
      check(r.first === 'mailto:' + mail && r.end === r.first && r.text === mail && r.whole, 'an e-mail address, when it is switched on, works at the top and at the end')
      check(!(await (await fetch(place)).text()).includes(mail), 'and is not in the file as one word')
      const q = await chrome.page({ script: false }); await q.go(place); const { root } = await q.say('DOM.getDocument'), { nodeId } = await q.say('DOM.querySelector', { nodeId: root.nodeId, selector: '.mail' })
      const { outerHTML } = await q.say('DOM.getOuterHTML', { nodeId }); check(/some\.body.*example.*com/.test(outerHTML.replace(/<[^>]+>/g, '')), 'and stands there in words without JavaScript', outerHTML.replace(/<[^>]+>/g, ''))
      check((await p.pdf()).toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g).length === 1, 'and the print is still one page') }
  }
} finally { await chrome.close(); server.close(); trial.close(); await rm(copy, { recursive: true, force: true }) }
console.log(bad ? `\n${bad} wrong` : '\nAll right'); process.exit(bad ? 1 : 0)
