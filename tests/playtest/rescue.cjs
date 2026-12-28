/* Provoca lo que puede pasar en un iPad: cámara congelada, video en pausa, detector colgado o caído.
   Uso: node tests/playtest/rescue.cjs <url> <carpeta de capturas>. Chromium no es Safari: comprueba el rescate, no la causa. */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const [base, out] = process.argv.slice(2)
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8')
const t0 = Date.now()
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), ...a)
let failed = false
const check = (name, ok, extra = '') => { if (!ok) failed = true; log(ok ? 'ok   ' : 'FALLO', name, extra) }

async function open(browser) {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true })).newPage()
  page.on('pageerror', (e) => { if (!/simulado/.test(e.message)) check('sin errores', false, e.message) })
  await page.route(/youtube\.com\/iframe_api/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-youtube.js') }))
  await page.route(/ytimg/, (r) => r.abort())
  await page.route(/pose\.worker/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-pose-worker.js') }))
  await page.addInitScript(() => {
    window.__songSeconds = 300
    localStorage.setItem('bSongs', '[{"id":"M7lc1UVf-VE","title":"x"}]')
    const bus = new BroadcastChannel('playtest')
    window.__tell = (m) => bus.postMessage(m)
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speaking: false, addEventListener() {}, speak(u) { bus.postMessage(u.text) } } })
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.__opens = 0
    navigator.mediaDevices.getUserMedia = (c) => { window.__opens++; return window.__broken ? Promise.reject(new DOMException('x', 'NotReadableError')) : ask(c) }
    window.__alive = () => { const v = document.getElementById('cam'); const a = v.currentTime; return new Promise((ok) => setTimeout(() => ok(!v.paused && v.srcObject?.getVideoTracks()[0].readyState === 'live' && v.currentTime !== a), 500)) }
  })
  await page.goto(`${base}bailar/`); await page.click('.song'); await page.click('#ready')
  await page.waitForFunction(() => !document.getElementById('pause').disabled, null, { timeout: 40000 })
  await page.waitForTimeout(3500)
  return page
}
const freeze = (page) => page.evaluate(() => document.getElementById('cam').srcObject.getTracks().forEach((t) => t.stop())) // sin aviso, como en Safari
const alive = (page) => page.evaluate(() => __alive())
const spinner = (page, on, ms = 9000) => page.waitForFunction((o) => document.getElementById('camBack').classList.contains('hide') !== o, on, { timeout: ms }).then(() => true, () => false)

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const cases = {
    'cámara congelada: se abre sola y sigue el mismo cuadro': async (p) => {
      await freeze(p); const t = Date.now()
      const seen = await spinner(p, true); await p.screenshot({ path: path.join(out, 'rescate-espera.png') })
      const back = await spinner(p, false)
      return [seen && back && await alive(p) && await p.evaluate(() => !document.getElementById('pause').disabled), `${((Date.now() - t) / 1000).toFixed(1)} s`]
    },
    'video en pausa: sigue sin abrir la cámara otra vez': async (p) => { await p.evaluate(() => document.getElementById('cam').pause()); await p.waitForTimeout(1500); return [await alive(p) && await p.evaluate(() => __opens === 1)] },
    'Reiniciar abre la cámara de cero': async (p) => {
      await freeze(p); await p.click('#restart')
      await p.waitForFunction(() => !document.getElementById('calib').classList.contains('hide'), null, { timeout: 5000 }); await p.waitForTimeout(600)
      const mirror = await p.evaluate(() => { const v = document.getElementById('mirror'); return !v.paused && v.videoWidth > 0 })
      await p.waitForFunction(() => !document.getElementById('pause').disabled, null, { timeout: 15000 })
      return [mirror && await alive(p)]
    },
    'detector colgado: arranca otro': async (p) => { let n = 1; p.on('worker', () => n++); await p.evaluate(() => __tell('__hang')); await p.waitForTimeout(6000); return [n === 2 && await spinner(p, false)] },
    'detector caído: arranca otro': async (p) => { let n = 1; p.on('worker', () => n++); await p.evaluate(() => __tell('__die')); await p.waitForTimeout(3000); return [n === 2 && await spinner(p, false)] },
    'cámara rota del todo: avisa, y «Probar otra vez» funciona': async (p) => {
      await p.evaluate(() => { window.__broken = true }); await freeze(p)
      await p.waitForFunction(() => !document.getElementById('problem').classList.contains('hide'), null, { timeout: 20000 })
      await p.evaluate(() => { window.__broken = false }); await p.click('#problemRetry')
      await p.waitForFunction(() => !document.getElementById('pause').disabled, null, { timeout: 20000 })
      return [await alive(p)]
    },
  }
  await Promise.all(Object.entries(cases).map(async ([name, run]) => {
    try { const p = await open(browser); const [ok, extra] = await run(p); check(name, ok, extra) } catch (e) { check(name, false, e.message.split('\n')[0]) }
  }))
  await browser.close()
  process.exit(failed ? 1 : 0)
})()
