/* Sustituye al detector: una "niña" sintética que reacciona a lo que oye, con retraso humano. */
let mode = 'still', since = 0
const reactions = [[/brazos/i, 'armsUp'], [/salta/i, 'jump'], [/Agáchate/i, 'squat'], [/suave|Despacito/i, 'sway'], [/bailar|bailando|Genial|bien bailas|Fantástico|Bravo|Súper/i, 'dance'], [/De pie|Ponte de pie/i, 'still'], [/__(\w+)/, null]]
new BroadcastChannel('playtest').onmessage = ({ data }) => {
  for (const [re, m] of reactions) { const hit = data.match(re); if (hit) { setTimeout(() => { mode = m ?? hit[1]; since = performance.now() }, m === 'still' || !m ? 0 : 900); return } }
}
const wave = (t, p) => 0.5 - 0.5 * Math.cos((t / p) * 2 * Math.PI)
function body(t) {
  const b = { x: 0.5, lift: 0, squat: 0, l: -1, r: -1, floor: 0.92, h: 0.62 }
  if (mode === 'armsUp') b.l = b.r = -1 + 2 * wave(t, 1.3)
  if (mode === 'jump') { const p = (t % 1.1) / 0.45; b.lift = p < 1 ? 0.5 * p * (1 - p) : 0; b.l = b.r = p < 1 ? 0.2 : -0.7 }
  if (mode === 'squat') { b.squat = 0.24 * wave(t, 1.5); b.l = b.r = -0.6 }
  if (mode === 'sway') { b.x += 0.04 * Math.sin(t * 1.6); b.l = 0.4 * Math.sin(t * 1.6); b.r = -b.l }
  if (mode === 'dance') { b.x += 0.05 * Math.sin(t * 3); b.l = Math.sin(t * 5); b.r = Math.sin(t * 5 + 2); b.squat = 0.04 * wave(t, 0.7) }
  if (mode === 'close') { b.h = 1.1; b.floor = 1.3 }
  return b
}
onmessage = ({ data }) => {
  if (data.type === 'init') { postMessage({ type: 'ready', delegate: 'simulado' }); return }
  data.bitmap.close()
  const { t } = data
  let out = null
  if (mode !== 'gone') {
    const b = body((performance.now() - since) / 1000), a = 4 / 3
    out = new Float32Array(99)
    const put = (i, dx, up) => { out[i * 3] = b.x + (dx * b.h) / a + (Math.random() - 0.5) * 0.004; out[i * 3 + 1] = b.floor - (up + b.lift) * b.h + (Math.random() - 0.5) * 0.004; out[i * 3 + 2] = 0.95 }
    for (let i = 0; i < 33; i++) put(i, 0, 1 - b.squat)
    put(7, 0.05, 1 - b.squat); put(8, -0.05, 1 - b.squat)
    for (const [s, arm, sh, el, wr, hip, kn, an] of [[1, b.l, 11, 13, 15, 23, 25, 27], [-1, b.r, 12, 14, 16, 24, 26, 28]]) {
      const y = 0.85 - b.squat, c = Math.sqrt(1 - Math.min(1, arm * arm))
      put(sh, s * 0.12, y); put(el, s * (0.14 + 0.14 * c), y + arm * 0.16); put(wr, s * (0.15 + 0.28 * c), y + arm * 0.32)
      put(hip, s * 0.07, 0.55 - b.squat); put(kn, s * (0.08 + b.squat * 0.3), 0.28 - b.squat / 2); put(an, s * 0.08, 0)
    }
  }
  postMessage({ type: 'pose', t, ms: 5, aspect: 4 / 3, data: out }, out ? [out.buffer] : [])
}
