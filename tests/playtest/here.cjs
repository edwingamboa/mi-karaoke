/* Partida simulada con «Música de esta tablet»: no debe abrir el micrófono y se acaba con Terminar.
   Uso: node tests/playtest/here.cjs <url> <carpeta de capturas>
   No dice nada de si el iPad mantiene sonando la otra app: eso solo se ve en uno de verdad. */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const [base, out] = process.argv.slice(2)
;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'] })
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true })).newPage()
  page.on('pageerror', (e) => { console.log('ERROR', e.stack); process.exit(1) })
  await page.route(/pose\.worker/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'fake-pose-worker.js'), 'utf8') }))
  await page.addInitScript(() => {
    const bus = new BroadcastChannel('playtest')
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speaking: false, addEventListener() {}, speak(u) { bus.postMessage(u.text) } } })
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.__mics = 0
    navigator.mediaDevices.getUserMedia = (c) => { if (c.audio) window.__mics++; return ask(c) }
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } })
  })
  const shot = (n) => page.screenshot({ path: path.join(out, `aqui-${n}.png`) })
  const until = (id, on) => page.waitForFunction(([i, o]) => document.getElementById(i).classList.contains('hide') !== o, [id, on], { timeout: 25000 })
  await page.goto(`${base}bailar/`); await page.waitForTimeout(400); await shot('1-lista')
  await page.click('#here'); await page.waitForTimeout(500); await shot('2-escoger')
  console.log('trazo por defecto:', await page.getAttribute('#strokes [aria-checked=true]', 'aria-label'), '· sesión:', await page.evaluate(() => navigator.audioSession.type))
  await page.click('#ready'); await until('calib', true); await until('calib', false)
  await page.waitForTimeout(14000); await shot('3-bailando')
  console.log('panel:', await page.textContent('#earText'))
  console.log('sin esperar a la música:', await page.evaluate(() => document.getElementById('music').classList.contains('hide')))
  await page.click('#pause'); await until('music', true); await page.click('#pause'); await until('music', false); console.log('pausa y sigue: ok')
  await page.click('#done'); await until('end', true); await page.waitForTimeout(1500); await shot('4-final')
  console.log('collages', await page.locator('#gallery canvas').count(), '· veces que abrió el micrófono:', await page.evaluate(() => window.__mics))
  await page.click('#quit'); await until('list', true); await page.click('#own'); console.log('con Tu música, sesión:', await page.evaluate(() => navigator.audioSession.type))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
