/* Sustituye al detector: una "niña" sintética que reacciona a lo que oye, con retraso humano. */
let mode = 'still', since = 0, turnAt = -1e9
const reactions = [[/de pie/i, 'still'], [/movete|cuadro|luz|colores|vueltica|abajo|arriba|pie!|avión|cielo/i, 'explore'], [/__(\w+)/, null]]
new BroadcastChannel('playtest').onmessage = ({ data }) => {
  if (mode === 'explore' && /vueltica y|una vueltica, desp/i.test(data)) { setTimeout(() => { turnAt = performance.now() }, 1500); return } // la invitan a girar y gira
  for (const [re, m] of reactions) { const hit = data.match(re); if (hit) { setTimeout(() => { mode = m ?? hit[1]; since = performance.now() }, m === 'still' || !m ? 0 : 900); return } }
}
const wave = (t, p) => 0.5 - 0.5 * Math.cos((t / p) * 2 * Math.PI)
function body(t) {
  const b = { x: 0.5, lift: 0, squat: 0, l: -1, r: -1, kl: 0, kr: 0, floor: 0.92, h: 0.62 }
  if (mode === 'explore') { const k = (performance.now() - turnAt) / 1400; if (k < 1) b.turn = k; b.sway = t % 8 < 3 ? 0.05 * Math.sin(t * 5) : 0; b.nod = t % 9 > 5 ? 0.05 * Math.sin(t * 5) : 0 // vueltas, cadera, cabeza, brazos por todas partes, pasos, patadas y sentadillas
    const q = Math.max(0, wave(t, 7) - 0.6) * 0.6
    b.x += 0.13 * Math.sin(t * 0.9); b.l = 1 - 2 * wave(t, 1.7); b.r = 1 - 2 * wave(t + 0.6, 2.1); b.squat = q
    b.kl = 0.6 * Math.max(0, wave(t, 3.1) - 0.5); b.kr = 0.6 * Math.max(0, wave(t + 1.5, 3.1) - 0.5)
  }
  if (mode === 'close') { b.h = 1.1; b.floor = 1.3 }
  return b
}
onmessage = ({ data }) => {
  if (data.type === 'init') { postMessage({ type: 'ready', delegate: 'simulado' }); return }
  if (mode === 'die') throw new Error('detector caído (simulado)')
  if (mode === 'hang') return
  data.bitmap.close()
  const { t } = data
  let out = null, turn = 0
  if (mode !== 'gone') {
    const b = body((performance.now() - since) / 1000), a = 4 / 3
    turn = (b.turn || 0) * 2 * Math.PI
    out = new Float32Array(99)
    const put = (i, dx, up) => { out[i * 3] = b.x + (dx * Math.cos((b.turn || 0) * 2 * Math.PI) * b.h) / a + (Math.random() - 0.5) * 0.004; out[i * 3 + 1] = b.floor - (up + b.lift) * b.h + (Math.random() - 0.5) * 0.004; out[i * 3 + 2] = 0.95 }
    for (let i = 0; i < 33; i++) put(i, b.nod || 0, 1 - b.squat)
    put(7, 0.05, 1 - b.squat); put(8, -0.05, 1 - b.squat)
    for (const [s, arm, sh, el, wr, hip, kn, an] of [[1, b.l, 11, 13, 15, 23, 25, 27], [-1, b.r, 12, 14, 16, 24, 26, 28]]) {
      const y = 0.85 - b.squat, c = Math.sqrt(1 - Math.min(1, arm * arm))
      put(sh, s * 0.12, y); put(el, s * (0.14 + 0.14 * c), y + arm * 0.16); put(wr, s * (0.15 + 0.28 * c), y + arm * 0.32)
      put(hip, (b.sway || 0) + s * 0.07, 0.55 - b.squat); put(kn, s * (0.08 + b.squat * 0.3), 0.28 - b.squat / 2); put(an, s * (0.08 + (s > 0 ? b.kl : b.kr)), 0.35 * (s > 0 ? b.kl : b.kr))
    }
  }
  postMessage({ type: 'pose', t, ms: 5, aspect: 4 / 3, data: out, turn }, out ? [out.buffer] : [])
}
