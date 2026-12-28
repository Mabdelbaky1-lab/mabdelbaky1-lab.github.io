// Drives Google Chrome without a window. Used for the pictures and the checks, never by the page itself.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && existsSync(p))
const KIND = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json' }

export const wait = ms => new Promise(r => setTimeout(r, ms))

/** Serves folders on this computer: { '/sofameter/': '/path/to/dist/' } */
export async function serve(folders) {
  const server = createServer(async (ask, answer) => {
    const path = decodeURIComponent(new URL(ask.url, 'http://x').pathname)
    const base = Object.keys(folders).filter(b => path.startsWith(b)).sort((a, b) => b.length - a.length)[0]
    try {
      let file = join(folders[base], normalize('/' + path.slice(base.length)))
      if (file.endsWith('/')) file += 'index.html'
      const bytes = await readFile(file)
      answer.writeHead(200, { 'content-type': KIND[extname(file)] || 'application/octet-stream' }).end(bytes)
    } catch { answer.writeHead(404).end('not here') }
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

/** Starts Chrome with an empty profile inside `folder`; close() ends it and removes the profile. */
export async function start(folder) {
  if (!CHROME) throw new Error('Google Chrome was not found. Put its path into CHROME.')
  const profile = await mkdtemp(join(folder, 'profile-'))
  const program = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'])
  const address = await new Promise((yes, no) => { let text = ''; program.stderr.on('data', d => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) yes(m[0]) }); program.on('exit', () => no(new Error('Chrome ended: ' + text))) })
  const socket = new WebSocket(address); await new Promise(r => socket.addEventListener('open', r))
  let number = 0; const open = new Map(), hears = new Map()
  socket.addEventListener('message', m => {
    const d = JSON.parse(m.data)
    if (d.id) { const [yes, no, what] = open.get(d.id); open.delete(d.id); d.error ? no(new Error(what + ': ' + d.error.message)) : yes(d.result) }
    else (hears.get(d.sessionId) || []).forEach(f => f(d.method, d.params))
  })
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => { open.set(++number, [yes, no, method]); socket.send(JSON.stringify({ id: number, method, params, sessionId })) })

  return {
    async page({ width = 390, height = 844, scale = 2, dark = false, calm = false, script = true, touch = false } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const say = (m, p) => send(m, p, sessionId), asked = [], problems = [], sizes = new Map()
      let loaded = () => {}
      hears.set(sessionId, [(m, p) => {
        if (m === 'Page.loadEventFired') loaded()
        if (m === 'Network.requestWillBeSent') asked.push(p.request.url)
        if (m === 'Network.responseReceived') sizes.set(p.requestId, { url: p.response.url, bytes: 0 })
        if (m === 'Network.dataReceived' && sizes.has(p.requestId)) sizes.get(p.requestId).bytes += p.dataLength
        if (m === 'Runtime.exceptionThrown') problems.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text)
        if (m === 'Log.entryAdded' && p.entry.level === 'error') problems.push(p.entry.text)
      }])
      await say('Page.bringToFront'); await say('Emulation.setFocusEmulationEnabled', { enabled: true })
      for (const d of ['Page', 'Runtime', 'Network', 'Log']) await say(d + '.enable')
      const size = (w, h, s = scale) => say('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile: touch })
      await size(width, height)
      if (touch) await say('Emulation.setTouchEmulationEnabled', { enabled: true })
      await say('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] })
      if (!script) await say('Emulation.setScriptExecutionDisabled', { value: true })
      const run = async text => { const r = await say('Runtime.evaluate', { expression: text, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value }
      return {
        say, run, size, asked, problems, sizes,
        async go(url, rest = 400) { const done = new Promise(r => { loaded = r }); await say('Page.navigate', { url }); await done; await wait(rest) },
        async key(key, code = key, windowsVirtualKeyCode = { Tab: 9, Enter: 13 }[key], text = key === 'Enter' ? '\r' : undefined) { await say('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text }); await say('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode }) },
        async picture({ clip, whole = false, format = 'png', quality } = {}) {
          const r = await say('Page.captureScreenshot', { format, quality, captureBeyondViewport: whole || !!clip, clip: clip && { scale: 1, ...clip } })
          return Buffer.from(r.data, 'base64')
        },
        async pdf() { return Buffer.from((await say('Page.printToPDF', { preferCSSPageSize: true, printBackground: false })).data, 'base64') },
      }
    },
    async close() { try { await send('Browser.close') } catch {} program.kill(); await wait(300); await rm(profile, { recursive: true, force: true, maxRetries: 5 }) },
  }
}
