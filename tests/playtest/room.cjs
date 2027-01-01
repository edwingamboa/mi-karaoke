/* Partida simulada con música propia: el micrófono oye un archivo (silencio, música a 120 y ruidos de gente).
   Uso: node tests/playtest/room.cjs <url> <carpeta de capturas> [tablet|movil|vertical]
   No dice nada del micrófono de la tablet ni de la música de verdad. */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const [base, out, device = 'tablet'] = process.argv.slice(2)
const size = { tablet: { width: 1280, height: 800 }, movil: { width: 800, height: 360 }, vertical: { width: 400, height: 860 } }[device]
const t0 = Date.now()
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5), ...a)

const RATE = 48000, BEFORE = 14, MUSIC = 46, AFTER = 60
const NOTES = [[262, 330, 392], [392], [523], [392], [220, 262, 330], [330], [440], [330], [175, 220, 262], [262], [349], [262], [196, 247, 294], [294], [392], [494]]
const pcm = Buffer.alloc(RATE * (BEFORE + MUSIC + AFTER) * 2)
for (let i = 0; i < pcm.length / 2; i++) {
  const t = i / RATE - BEFORE
  let x = (Math.random() - 0.5) * 0.002
  if (t >= 0 && t < MUSIC) { const k = t % 0.5, h = t % 0.25; x += 0.5 * Math.exp(-k * 26) * Math.sin(2 * Math.PI * 80 * k) + 0.1 * Math.exp(-h * 90) * (Math.random() * 2 - 1) + NOTES[Math.floor(t / 0.25) % 16].reduce((s, f) => s + 0.07 * Math.exp(-(t % 0.25) * 5) * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(4 * Math.PI * f * t) + 0.25 * Math.sin(6 * Math.PI * f * t)), 0) }
  // después, ruidos sueltos de gente: no son música
  if (t >= MUSIC && Math.sin(t * 2.3) > 0) { const v = t % 0.4; x += 0.12 * Math.sin(Math.PI * v / 0.4) * (Math.random() * 2 - 1) }
  pcm.writeInt16LE(Math.round(x * 32000), i * 2)
}
const head = Buffer.alloc(44)
head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40)
const wav = path.join(out, `${device}-ritmo.wav`)
fs.writeFileSync(wav, Buffer.concat([head, pcm]))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const page = await (await browser.newContext({ viewport: size, hasTouch: true })).newPage()
  const foreign = new Set()
  page.on('pageerror', (e) => { log('ERROR', e.stack); process.exit(1) })
  page.on('console', (m) => { if (m.text().startsWith('VOZ')) log(m.text()); else if (m.type() === 'error') log('consola', m.text().slice(0, 160)) })
  page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && !r.url().startsWith(new URL(base).origin)) foreign.add(u.host) })
  await page.route(/pose\.worker/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'fake-pose-worker.js'), 'utf8') }))
  await page.addInitScript(() => {
    const bus = new BroadcastChannel('playtest')
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speaking: false, addEventListener() {}, speak(u) { console.log('VOZ ' + u.text); bus.postMessage(u.text) } } })
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.__mics = []
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (c.audio && window.__noMic) throw new DOMException('no', 'NotAllowedError')
      const s = await ask(c)
      if (c.audio) window.__mics.push(s.getAudioTracks()[0])
      return s
    }
  })
  const shot = (n) => page.screenshot({ path: path.join(out, `${device}-m${n}.png`) })
  const hidden = (id) => page.evaluate((i) => document.getElementById(i).classList.contains('hide'), id)
  const until = (id, on, ms = 20000) => page.waitForFunction(([i, o]) => document.getElementById(i).classList.contains('hide') !== o, [id, on], { timeout: ms })
  const micOff = () => page.evaluate(() => __mics.length > 0 && __mics.every((t) => t.readyState === 'ended'))

  await page.goto(`${base}bailar/`); await page.waitForTimeout(400); await shot('1-lista')
  await page.click('#own'); await page.waitForTimeout(500)
  await page.evaluate(() => { window.__noMic = true }); await page.click('#ready'); await until('problem', true); await shot('2-sin-permiso'); log('sin permiso:', await page.textContent('#problemText'))
  await page.evaluate(() => { window.__noMic = false }); await page.click('#problemRetry'); await until('calib', true)
  await until('calib', false); await until('music', true); await shot('3-espera'); log('espera a la música:', await page.textContent('#musicText'))
  await until('music', false); log('oye la música y arranca')
  const eq = () => page.evaluate(() => ({ barras: [...document.querySelectorAll('#eq i')].map((b) => Number(b.style.getPropertyValue('--v'))), texto: document.getElementById('earText').textContent }))
  await page.waitForTimeout(1500); log('ecualizador:', JSON.stringify(await eq()))
  await page.waitForTimeout(7000)
  const pulse = await page.evaluate(() => new Promise((ok) => {
    const el = document.getElementById('earPulse'), peaks = [], v = []
    let step = 0
    const end = performance.now() + 6000
    requestAnimationFrame(function f(t) {
      v.push([t, Number(el.style.getPropertyValue('--pulse'))])
      const n = v.length
      if (n > 2 && v[n - 2][1] > 0.6 && v[n - 2][1] >= v[n - 3][1] && v[n - 2][1] > v[n - 1][1] && v[n - 2][0] - (peaks.at(-1) ?? 0) > 150) peaks.push(v[n - 2][0])
      if (n > 1) step = Math.max(step, Math.abs(v[n - 1][1] - v[n - 2][1]))
      if (t < end) requestAnimationFrame(f)
      else ok({ golpes: peaks.length, bpm: Math.round((60000 * (peaks.length - 1)) / (peaks.at(-1) - peaks[0])), fps: Math.round(n / 6) })
    })
  }))
  log('pulso (debe rondar 120):', JSON.stringify(pulse)); await shot('4-ritmo')
  await page.click('#pause'); await page.waitForTimeout(400); log('pausa:', !(await hidden('music')), await page.textContent('#musicText')); await page.click('#pause'); await page.waitForTimeout(500); log('sigue:', await hidden('music'))
  await page.evaluate(() => new BroadcastChannel('playtest').postMessage('__groove'))
  await page.waitForSelector('#deck [aria-label="Insignia Al ritmo"]', { timeout: 20000 }); await page.waitForTimeout(1200); await shot('5-ritmo'); log('insignia de ritmo: ok')
  await until('end', true, 45000); await page.waitForTimeout(1800); await shot('6-final')
  log('acaba solo aunque siga el ruido; collages', await page.locator('#gallery canvas').count(), 'micrófono apagado:', await micOff())
  await page.click('#again'); await until('calib', true); await until('calib', false); await page.click('#music #resume'); await page.waitForTimeout(3500)
  log('sin oír nada también deja empezar:', await hidden('music')); await page.click('#done'); await until('pose', true); await shot('6-pose'); await until('end', true); log('botón de terminar: ok; micrófono apagado:', await micOff())
  await page.click('#quit'); await until('list', true)
  log('cámara apagada al salir:', await page.evaluate(() => document.getElementById('cam').srcObject === null), '· servidores externos:', [...foreign].join(', ') || 'ninguno')
  await page.click('#openAlbum'); await page.waitForSelector('#albumList li'); await page.waitForTimeout(400); await shot('7-galeria')
  log('galería: bailes', await page.locator('#albumList li').count(), '· cuadros', await page.locator('#albumList button').count(), '·', await page.textContent('#albumList time'))
  await page.locator('#albumList li').last().locator('div button').first().click(); await page.waitForTimeout(400); await shot('8-cuadro')
  const poses = () => page.evaluate(() => [...document.querySelectorAll('#albumList .pose')].filter((i) => i.offsetWidth).length)
  const before = await poses(); await page.click('#artPose'); await page.waitForTimeout(300); await shot('8-sin-pose'); const after = await poses(); log('poses en la galería:', before, '· al ocultarlas:', after); if (!before || after) throw new Error('la pose no se oculta')
  await page.click('#artPose'); await page.click('#art [data-close]'); await page.locator('#albumList .share').last().click()
  for (const [name, id] of [['sueltos', 'shareApart'], ['collage', 'shareTogether'], ['collage-sin-pose', 'sharePose']]) { await page.click('#' + id); await until('shareWait', false); await page.waitForTimeout(300); await shot('9-' + name) }
  await browser.close()
  fs.unlinkSync(wav)
})().catch((e) => { console.error(e); process.exit(1) })
