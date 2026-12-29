/* Aviso de versión nueva, sobre la web compilada. Uso: node tests/playtest/version.cjs <url> <carpeta de capturas> */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const [base, out] = process.argv.slice(2)
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8')
let failed = false
const check = (name, ok) => { if (!ok) failed = true; console.log(ok ? 'ok   ' : 'FALLO', name) }

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const back = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) // volver a la app
  const seen = (p) => p.locator('#update').isVisible()
  await Promise.all([['menu', '', 1280, 800], ['cantar', 'cantar/', 800, 360], ['bailar', 'bailar/', 400, 860]].map(async ([name, url, width, height]) => {
    const p = await (await browser.newContext({ viewport: { width, height }, hasTouch: true })).newPage()
    p.on('pageerror', (e) => { console.log(e.message); check(`${name}: sin errores`, false) })
    let mode = 'same'
    await p.route(/version\.json/, (r) => (mode === 'new' ? r.fulfill({ json: { version: 'otra' } }) : mode === 'offline' ? r.abort() : r.continue()))
    await p.route(/youtube\.com\/iframe_api/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-youtube.js') }))
    await p.route(/pose\.worker/, (r) => r.fulfill({ contentType: 'text/javascript', body: read('fake-pose-worker.js') }))
    await p.route(/ytimg|lrclib/, (r) => r.abort())
    await p.addInitScript(() => localStorage.setItem('bSongs', '[{"id":"M7lc1UVf-VE","title":"Canción"}]'))
    const first = p.waitForResponse(/version\.json/)
    await p.goto(base + url)
    check(`${name}: existe version.json`, (await first).ok())
    await p.waitForTimeout(400)
    check(`${name}: con la misma versión no avisa`, !(await seen(p)))
    if (name === 'menu') check('menu: dice la fecha y hora de la versión', /^Versión del \d+ de \S+ de \d{4}(,| a las) \d+:\d\d$/.test(await p.textContent('#version')))
    mode = 'offline'; await back(p); await p.waitForTimeout(300)
    check(`${name}: sin conexión no avisa`, !(await seen(p)))
    mode = 'new'; await back(p); await p.waitForTimeout(500)
    check(`${name}: con otra versión avisa`, await seen(p))
    await p.screenshot({ path: path.join(out, `version-${name}.png`) })
    if (name === 'bailar') {
      await p.click('.song'); check('bailar: al empezar se quita', !(await seen(p)))
      await p.goto(base + url); await p.waitForTimeout(600)
    }
    if (name === 'cantar') {
      await p.click('.bar [data-open=song]'); await p.fill('#url', 'https://youtu.be/M7lc1UVf-VE'); await p.press('#url', 'Enter'); await p.waitForTimeout(300)
      check('cantar: con un video no se ve', !(await seen(p)))
      await p.goto(base + url); await p.waitForTimeout(600)
    }
    mode = 'same'
    await Promise.all([p.waitForEvent('load'), p.click('#update button')]); await p.waitForTimeout(600)
    check(`${name}: actualizar recarga y ya no avisa`, !(await seen(p)))
  }))
  await browser.close()
  process.exit(failed ? 1 : 0)
})()
