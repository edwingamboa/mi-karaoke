/* Partida simulada completa. Uso: node tests/playtest/run.cjs <url> <carpeta de capturas> [tablet|movil]
   No es una prueba en la tablet: comprueba el recorrido, no el rendimiento ni la detección real. */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const [base, out, device = 'tablet'] = process.argv.slice(2)
const size = { tablet: { width: 1280, height: 800 }, movil: { width: 800, height: 360 }, vertical: { width: 400, height: 860 } }[device]
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8')
const t0 = Date.now()
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), ...a)

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const page = await (await browser.newContext({ viewport: size, hasTouch: true })).newPage()
  const foreign = new Set()
  page.on('pageerror', (e) => { log('ERROR', e.stack); process.exit(1) })
  page.on('console', (m) => { if (m.text().startsWith('VOZ')) log(m.text()); else if (m.type() === 'error') log('consola', m.text().slice(0, 160)) })
  page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && !r.url().startsWith(new URL(base).origin)) foreign.add(u.host) })
  await page.route(/youtube\.com\/iframe_api/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-youtube.js') }))
  await page.route(/oembed/, (r) => r.fulfill({ json: { title: 'Canción de prueba para bailar' }, headers: { 'access-control-allow-origin': '*' } }))
  await page.route(/\/api\/v1\/search/, (r) => r.fulfill({ json: [['M7lc1UVf-VE', 'Baile <b>de</b> prueba', 185], ['aaaaaaaaaaa', 'Otra canción para bailar', 142]].map(([videoId, title, lengthSeconds]) => ({ type: 'video', videoId, title, author: 'Canal', lengthSeconds })), headers: { 'access-control-allow-origin': '*' } }))
  await page.route(/pipedapi|private\.coffee/, (r) => r.abort())
  await page.route(/ytimg/, (r) => r.abort())
  await page.route(/pose\.worker/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-pose-worker.js') }))
  await page.addInitScript(() => {
    window.__songSeconds = 75
    const bus = new BroadcastChannel('playtest')
    window.__tell = (m) => bus.postMessage(m)
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speaking: false, addEventListener() {}, speak(u) { console.log('VOZ ' + u.text); bus.postMessage(u.text) } } })
  })
  const shot = (n) => page.screenshot({ path: path.join(out, `${device}-${n}.png`) })
  const hidden = (id) => page.evaluate((i) => document.getElementById(i).classList.contains('hide'), id)
  const until = (id, on, ms = 20000) => page.waitForFunction(([i, o]) => document.getElementById(i).classList.contains('hide') !== o, [id, on], { timeout: ms })

  await page.goto(base); await page.waitForTimeout(400); await shot('0-menu')
  await page.click('.door.dance'); await page.waitForTimeout(400); await shot('1-vacio')
  await page.click('#pick [data-find]')
  await page.fill('#q', 'https://ejemplo.com/x'); await page.press('#q', 'Enter'); await page.waitForTimeout(200); log('enlace malo:', await page.textContent('#findMsg'))
  await page.fill('#q', 'baile de prueba'); await page.press('#q', 'Enter'); await page.waitForSelector('#ytRes button'); await page.waitForTimeout(200); await shot('2-buscar')
  await page.click('#ytRes button'); await until('space', true); log('buscar y elegir: ok, sin barrera')
  await page.click('#quit'); await page.click('#adult')
  log('ajustes sin barrera:', await page.isVisible('#settings')); await page.waitForTimeout(300); await shot('2-ajustes')
  await page.click('#settings [data-close]'); await page.waitForTimeout(300); await shot('3-lista')
  await page.click('.song'); await page.waitForTimeout(800); await shot('4-espacio')
  await page.click(`#characters button:nth-child(${process.argv[5] || 1})`); await page.waitForTimeout(200); await shot('4-personaje')
  await page.click('#palettes button:nth-child(4)'); await page.click('#palettes .mine')
  await until('mix', true); for (const [x, y] of [[0.9, 0.5], [0.3, 0.2], [0.5, 0.5]]) { const b = await page.locator('#mixWheel').boundingBox(); await page.mouse.click(b.x + b.width * x, b.y + b.height * y) }
  await page.waitForTimeout(200); await shot('4-mis-colores'); await page.click('#mixDone'); await page.waitForTimeout(200); await shot('4-paleta')
  log('paleta propia:', await page.evaluate(() => localStorage.getItem('bSettings')))
  await page.click('#ready'); await until('calib', true)
  await page.evaluate(() => __tell('__close')); await page.waitForTimeout(700); await shot('5-calibrar-lejos')
  await page.evaluate(() => __tell('__still')); await page.waitForTimeout(2000); await shot('6-calibrar')
  await until('calib', false); log('calibrado')
  const p = page.locator('#stage')
  await page.waitForTimeout(6000); await shot('7-libre')
  let away = false, n = 0, posed = false
  const posing = until('pose', true, 110000).then(async () => { posed = true; await shot('9-pose'); await page.waitForSelector('#poseArt i'); await shot('9-pose-cuenta') })
  const started = Date.now()
  while (await hidden('end') && Date.now() - started < 110000) {
    await page.waitForTimeout(3300)
    if (n++ < 28) await p.screenshot({ path: path.join(out, `${device}-8-ronda-${String(n).padStart(2, '0')}.png`) })
    if (!away && n === 5) {
      away = true
      await page.evaluate(() => __tell('__gone')); await page.waitForTimeout(2500); await shot('9-fuera'); await page.evaluate(() => __tell('__explore'))
      await page.waitForTimeout(1500)
      await page.evaluate(() => __yt.pauseVideo()); await page.waitForTimeout(3500); await shot('9-musica'); await page.click('#resume')
    }
  }
  await posing; await page.waitForTimeout(2500); await shot('a-final'); log('pose final:', posed); log('collages', await page.locator('#gallery canvas').count())
  await page.evaluate(() => __tell('__gone')); await page.waitForTimeout(1600); await shot('a-final-sin-nadie'); await page.evaluate(() => __tell('__still')) // sin tarjeta de «volvé»
  await page.click('#again'); await until('calib', true); await until('calib', false); await page.waitForTimeout(3000)
  log('repite ok; sin final a la vista:', await hidden('end')); await shot('b-repite')
  await page.click('#pause'); await page.waitForTimeout(400); log('pausa al momento:', !(await hidden('music'))); await shot('b-pausa'); await page.click('#pause'); await page.waitForTimeout(700); log('sigue:', await hidden('music'))
  await page.click('#quit'); await page.waitForTimeout(300)
  log('cámara apagada al salir:', await page.evaluate(() => document.getElementById('cam').srcObject === null))
  await page.evaluate(() => { window.__ytError = 150 }); await page.click('.song'); await page.waitForTimeout(500); await shot('c-error'); log('error:', await page.textContent('#problemText'))
  log('servidores externos:', [...foreign].join(', '))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
