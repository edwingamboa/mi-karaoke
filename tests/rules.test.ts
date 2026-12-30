import { describe, expect, it } from 'vitest'
import type { Brush } from '../src/bailar/body/types'
import { BADGES } from '../src/bailar/rules/badges'
import { RULES } from '../src/bailar/rules/config'
import { CHALLENGES, CHALLENGE_IDS, kindOf, nextChallenge, type ChallengeId } from '../src/bailar/rules/challenges'
import { Painting, type Dab } from '../src/bailar/rules/painting'
import { makeOutfit, PALETTE_IDS, wheelColor } from '../src/bailar/visuals/outfit'
import { FORE, joints, UPPER } from '../src/bailar/figure'
import { bump, explore, seeded, Sim, type Body } from './helpers'

const CHILD = { h: 0.5, floor: 0.85 }

/** Baila `seconds` con el detector de verdad y una persona simulada. */
function dance(at: (s: number) => Partial<Body>, { seconds = 200, fps = 20, base = {} as Partial<Body> } = {}) {
  const sim = new Sim(fps).calibrate(base)
  const p = new Painting(1.2, RULES, seeded(3))
  const done: number[] = []
  let stuck = 0
  let t = 0
  sim.bus.on('throw', (x) => p.throw(x))
  sim.bus.on('movement', (m) => { if (m === 'spin') p.turn(); })
  sim.bus.on('trick', (k) => p.trick(k))
  p.on('full', () => { if (done.length < p.number) done.push(t) })
  p.on('stuck', () => { stuck++ })
  p.start()
  for (; t < seconds; t += 1 / fps) { sim.run(1000 / fps - 0.01, () => at(t)); p.update(1 / fps) }
  return { p, sim, done, stuck }
}
const PARTS: Brush[] = ['handL', 'footR', 'handR', 'footL', 'hip']
/** Una pincelada corta en un punto (en -1…1). */
const touch = (p: Painting, brush: Brush, x: number, up: number) => p.throw({ brush, x, up, power: 1, from: { x: x - 0.02, up } })
/** Pinta rayas por todo el cuadro hasta cubrir esa parte. */
const scribble = (p: Painting, until: number) => { for (let i = 0; i < 3000 && p.covered < until; i++) touch(p, PARTS.filter((b) => p.active(b))[i % 2] ?? 'hip', -0.95 + 1.9 * ((i * 0.7549) % 1), -0.95 + 1.9 * ((i * 0.5698) % 1)) }
const swing = (s: number, w = 4) => 0.05 + 0.42 * (0.5 - 0.5 * Math.cos(s * w))

describe('llenar el espacio de luz', () => {
  it('quieta no pinta nada, aunque el detector tiemble', () => {
    const { p, sim, stuck } = dance(() => ({}), { seconds: 30 })
    expect(sim.throws).toEqual([])
    expect(p.covered).toBe(0)
    expect(stuck).toBeGreaterThan(2)
  })
  it.each([
    ['adulto a 20 por segundo', {}, 20],
    ['niña lejos, al mínimo de 15', CHILD, 15],
  ])('bailando con todo el cuerpo se llena en un rato corto, pero solo cambia de cuadro al girar (%s)', (_n, base, fps) => {
    const { p, done } = dance((s) => explore(s, base), { base, fps, seconds: 60 })
    expect(done[0]).toBeGreaterThan(8)
    expect(done[0]).toBeLessThan(40)
    expect(p.number).toBe(1)
    const turns = dance((s) => ({ ...explore(s, base), turn: s % 20 > 18.5 ? (s % 20 - 18.5) / 1.5 : 0 }), { base, fps, seconds: 62 })
    expect(turns.p.number).toBe(4)
  })
  it.each<[string, (s: number) => Partial<Body>]>([
    ['un brazo', (s) => ({ armL: swing(s) })],
    ['agacharse', (s) => ({ squat: 0.25 * bump((s / 2) % 1) })],
  ])('repetir solo %s no basta', (_n, at) => {
    const { p, done } = dance(at, { seconds: 120 })
    expect(done).toEqual([])
    expect(p.covered).toBeGreaterThan(0.005)
    expect(p.covered).toBeLessThan(0.65)
  })
  it('solo con los brazos se tarda mucho más que con todo el cuerpo', () => {
    const [arms, all] = [(s: number) => ({ armL: swing(s), armR: swing(s, 3.1) }), (s: number) => explore(s)].map((at) => dance(at, { seconds: 90 }).done[0] ?? Infinity)
    expect(arms).toBeGreaterThan(all * 2)
  })
  it('la fuerza cambia el grosor, no el sitio ni la forma del trazo', () => {
    const draw = (ms: number) => {
      const sim = new Sim(30).calibrate(); const p = new Painting(); const out: Dab[] = []
      p.on('dab', (d) => { if (d.brush === 'handL') out.push(d) }); p.start()
      sim.bus.on('throw', (t) => p.throw(t))
      for (let i = 0; i < 4; i++) sim.run(ms, (k) => ({ armL: 0.05 + 0.42 * bump(k) }))
      return { thick: Math.max(...out.map((d) => d.radius / RULES.radius)), dabs: out }
    }
    const [soft, hard] = [draw(1800), draw(600)]
    expect(soft.thick).toBeLessThan(1.15)
    expect(hard.thick).toBeGreaterThan(soft.thick * 1.1)
    expect(hard.thick).toBeLessThanOrEqual(RULES.strong)
    // el rápido pasa por donde pasó el lento
    for (const d of hard.dabs) expect(Math.min(...soft.dabs.map((e) => Math.hypot(d.x - e.x, d.y - e.y)))).toBeLessThan(0.14)
  })
  it('un gesto seguido es una pincelada seguida: sin puntos sueltos ni saltos', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const dabs: Dab[] = []
    p.on('dab', (d) => { if (d.brush === 'handR') dabs.push(d) })
    sim.run(400, () => ({ armR: 0.15 })).run(900, (k) => ({ armR: 0.15 + 0.32 * k })).run(500, () => ({ armR: 0.47 }))
    expect(dabs.length).toBeGreaterThan(8)
    for (const [i, d] of dabs.entries()) {
      const from = d.trail.at(-1)!
      if (i) expect([from.x, from.y]).toEqual([dabs[i - 1].x, dabs[i - 1].y]) // cada tramo sigue al anterior
      expect(Math.hypot(d.x - from.x, d.y - from.y)).toBeLessThan(0.3)
    }
    // y sin principio no deja nada: solo se apoya el pincel
    const before = dabs.length
    p.update(5); p.throw({ brush: 'handR', x: 0.5, up: 0.5 })
    expect(dabs.length).toBe(before)
  })
  it.each([[20, {}], [15, CHILD]] as [number, Partial<Body>][])('los pies no dejan puntos sueltos (%i por segundo)', (fps, base) => {
    const { sim } = dance((s) => explore(s, base), { seconds: 40, fps, base })
    const starts = sim.throws.filter((t) => t.from && (t.brush === 'footL' || t.brush === 'footR'))
    expect(starts.length).toBeGreaterThan(5)
    for (const t of starts) expect(Math.hypot(t.x - t.from!.x, t.up - t.from!.up)).toBeGreaterThan(0.045)
  })
  it('subir el brazo estirado dibuja un arco dentro del cuadro, no una raya en el borde', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const dabs: Dab[] = []; p.on('dab', (d) => { if (d.brush === 'handR') dabs.push(d) })
    sim.run(400, () => ({ armR: 0.13 })).run(1200, (k) => ({ armR: 0.13 + 0.34 * k }))
    expect(Math.max(...dabs.map((d) => d.x))).toBeGreaterThan(0.68)
    for (const d of dabs) expect(Math.max(d.x, d.y, 1 - d.y)).toBeLessThan(0.98)
  })
  it('un salto del detector no pinta', () => {
    const s = new Sim().calibrate()
    s.run(250, () => ({ x: 0.95 })).run(250, () => ({ x: 0.05 }))
    expect(s.throws).toEqual([])
  })
  describe('dibujar con la mano', () => {
    const REST: [number, number] = [0.17, 0.53]
    type Stroke = [number, number][]
    /** Dibuja con la mano derecha como una persona: sube, espera un instante, traza y baja el brazo entre trazos. */
    const write = (strokes: Stroke[], { fps = 30, noise = 0.001, aspect = 1.3 } = {}) => {
      const sim = new Sim(fps, noise).calibrate({ handR: REST, handL: REST })
      sim.tracker.canvas = aspect
      const p = new Painting(aspect); const dabs: Dab[] = []
      p.on('dab', (d) => dabs.push(d)); p.start(); sim.bus.on('throw', (t) => p.throw(t))
      let from = REST
      const go = (to: [number, number], ms: number) => { const a = from; sim.run(ms, (k) => ({ handL: REST, handR: [a[0] + (to[0] - a[0]) * k, a[1] + (to[1] - a[1]) * k] })); from = to }
      for (const st of strokes) {
        go(st[0], 500); go(st[0], 350)
        for (const q of st.slice(1)) go(q, Math.max(200, Math.hypot(q[0] - from[0], q[1] - from[1]) / 0.00055))
        go(st.at(-1)!, 150); go(REST, 300); go(REST, 500)
      }
      const parts: Dab[][] = []
      for (const d of dabs) { const l = parts.at(-1)?.at(-1); const f = d.trail.at(-1)!; if (l && f.x === l.x && f.y === l.y) parts.at(-1)!.push(d); else parts.push([d]) }
      return { dabs, parts, p }
    }
    const E: Stroke[] = [[[0.2, 1], [-0.02, 1], [-0.02, 0.68], [0.2, 0.68]], [[-0.02, 0.84], [0.15, 0.84]]]
    it.each([[30, 0.001, 1.3], [20, 0.006, 1.3], [30, 0.004, 0.72]])('una E son dos trazos: al bajar el brazo la esponja se levanta (%i/s, temblor %f, forma %f)', (fps, noise, aspect) => {
      const { parts } = write(E, { fps, noise, aspect })
      expect(parts.length).toBe(2)
      const xs = parts[0].map((d) => d.x); const ys = parts[0].map((d) => d.y)
      // el lomo a la izquierda, y las puntas de arriba y abajo a la derecha y a la misma distancia
      expect(xs[0] - Math.min(...xs)).toBeGreaterThan(0.08)
      expect(Math.abs(xs[0] - xs.at(-1)!)).toBeLessThan(0.035)
      expect(ys.at(-1)! - ys[0]).toBeGreaterThan(0.12)
      // la rayita, plana y en medio
      const bar = parts[1].map((d) => d.y)
      expect(Math.max(...bar) - Math.min(...bar)).toBeLessThan(0.03)
      expect(Math.abs(bar[0] - (ys[0] + ys.at(-1)!) / 2)).toBeLessThan(0.03)
    })
    it('suaviza el temblor sin cambiar el trazo', () => {
      const { dabs } = write([[[-0.15, 0.95], [0.25, 0.95]]], { noise: 0.008 })
      const ys = dabs.map((d) => d.y); const mean = ys.reduce((a, b) => a + b, 0) / ys.length
      expect(Math.max(...ys.map((y) => Math.abs(y - mean)))).toBeLessThan(0.02)
      expect(Math.max(...dabs.map((d) => d.x)) - Math.min(...dabs.map((d) => d.x))).toBeGreaterThan(0.15)
    })
    it('el personaje nunca se estira, haga lo que haga', () => {
      const sim = new Sim(30, 0.004).calibrate(); let checked = 0
      sim.bus.on('pose', (p) => { const j = joints(p); for (const l of [j.arms.l, j.arms.r]) { expect(Math.hypot(l.end.x - l.from.x, l.end.y - l.from.y)).toBeLessThan(UPPER + FORE); checked++ } })
      for (let t = 0; t < 12; t += 0.1) sim.run(99, () => explore(t))
      expect(checked).toBeGreaterThan(500)
    })
    it('estirando los brazos en el sitio no se pintan marcos; con un paso o empinándose se llega al borde', () => {
      const dabs: Dab[] = []
      const { p, sim } = dance(() => ({}), { seconds: 0 })
      p.on('dab', (d) => dabs.push(d))
      for (let t = 0; t < 30; t += 0.05) sim.run(49.9, () => ({ armL: 0.05 + 0.44 * bump(t / 1.7), armR: 0.05 + 0.44 * bump(t / 2.3), kickL: 0.3 * bump(t / 3) }))
      expect(dabs.length).toBeGreaterThan(200)
      for (const d of dabs) expect(Math.min(d.x, d.y, 1 - d.x, 1 - d.y), d.brush).toBeGreaterThan(0.06)
      const reach = (at: (k: number) => Partial<Body>) => {
        const s = new Sim(30).calibrate(); const far = { x: -1, up: -1 }
        s.bus.on('sponges', ({ handR }) => { if (handR) { far.x = Math.max(far.x, handR.x); far.up = Math.max(far.up, handR.up) } })
        s.run(500, () => ({ armR: 0.25 })).run(900, at); return far
      }
      expect(reach(() => ({ armR: 0.48, lift: 0.07 })).up).toBeGreaterThan(0.92)
      expect(reach((k) => ({ armR: 0.25, x: 0.5 - 0.13 * Math.min(1, k * 2) })).x).toBeGreaterThan(0.95)
    })
    it('la pintura cae donde el personaje lleva la esponja', () => {
      const sim = new Sim(30).calibrate(); const p = new Painting(); p.start()
      let now: Dab | null = null; let checked = 0
      p.on('dab', (d) => { now = d }); sim.bus.on('throw', (t) => p.throw(t))
      sim.bus.on('sponges', (s) => {
        if (now?.brush === 'handR' && s.handR) { const at = p.place(s.handR); expect(Math.hypot(at.x - now.x, at.y - now.y)).toBeLessThan(0.02); expect(s.handR.down).toBe(true); checked++ }
        now = null
      })
      sim.run(700, () => ({ handR: [0.3, 0.8] })).run(1500, (k) => ({ handR: [0.3 - 0.4 * k, 0.8 + 0.2 * k] }))
      expect(checked).toBeGreaterThan(8)
    })
  })
  it.each([[20, {}], [15, CHILD]] as [number, Partial<Body>][])('un meneo de cadera normal pinta a los dos lados (%i por segundo)', (fps, base) => {
    const { p, sim } = dance((s) => ({ ...base, sway: 0.05 * Math.sin(s * 5) }), { seconds: 10, fps, base })
    const hips = sim.throws.filter((t) => t.brush === 'hip')
    expect(hips.length).toBeGreaterThan(15)
    expect(sim.throws.every((t) => t.brush === 'hip')).toBe(true)
    expect(Math.min(...hips.map((t) => t.x))).toBeLessThan(-0.06)
    expect(Math.max(...hips.map((t) => t.x))).toBeGreaterThan(0.06)
    expect(p.covered).toBeGreaterThan(0.005)
  })
  it.each([[20, {}, 1.3], [15, CHILD, 0.72]] as [number, Partial<Body>, number][])('la esponja de la cadera va hacia donde se mueve la cadera, en todas las direcciones (%i por segundo)', (fps, base, aspect) => {
    const at = (body: Partial<Body>) => {
      const sim = new Sim(fps).calibrate(base); sim.tracker.canvas = aspect
      let last = { x: 0, up: 0 }
      sim.bus.on('sponges', ({ hip }) => { if (hip) last = { x: hip.x * aspect, up: hip.up } })
      sim.run(600, () => base); const home = last
      sim.run(700, (k) => ({ ...base, sway: (body.sway ?? 0) * Math.min(1, k * 2), squat: (body.squat ?? 0) * Math.min(1, k * 2) }))
      return { x: last.x - home.x, up: last.up - home.up }
    }
    const [l, r, down, up] = [at({ sway: 0.05 }), at({ sway: -0.05 }), at({ squat: 0.04 }), at({ squat: -0.03 })]
    const short = Math.min(1, aspect)
    for (const [d, main, other] of [[l, -l.x, l.up], [r, r.x, r.up], [down, -down.up, down.x], [up, up.up, up.x]] as const) {
      expect(main, JSON.stringify(d)).toBeGreaterThan(0.2 * short)
      expect(main).toBeLessThan(0.55 * short)
      expect(Math.abs(other)).toBeLessThan(0.06)
    }
    const big = at({ sway: 0.12, squat: 0.2 })
    expect(Math.hypot(big.x, big.up)).toBeLessThan(0.68 * short)
  })
  it('un círculo con la cadera dibuja un círculo, no una mancha detrás del personaje', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 }); const dabs: Dab[] = []
    p.on('dab', (d) => { if (d.brush === 'hip') dabs.push(d) })
    for (let t = 0; t < 6; t += 0.05) sim.run(49.9, () => ({ sway: 0.05 * Math.sin(t * 3), squat: 0.035 * Math.cos(t * 3) }))
    const ring = dabs.slice(12); const xs = ring.map((d) => d.x * 1.2); const ys = ring.map((d) => d.y)
    const mid = (v: number[]) => (Math.max(...v) + Math.min(...v)) / 2
    const far = ring.map((_, i) => Math.hypot(xs[i] - mid(xs), ys[i] - mid(ys)))
    expect(Math.min(...far)).toBeGreaterThan(RULES.radius * 2) // el centro queda hueco
    expect(new Set(ring.map((_, i) => Math.floor((Math.atan2(ys[i] - mid(ys), xs[i] - mid(xs)) / Math.PI + 1) * 3.99))).size).toBe(8)
  })
  it('quien baila sin parar pinta aunque no se detenga: subir el brazo una y otra vez basta', () => {
    const { p } = dance((s) => ({ armL: swing(s, 5) }), { seconds: 8 })
    expect(p.covered).toBeGreaterThan(0.02)
  })
})

describe('retos', () => {
  it('empieza con todo el cuerpo; luego salen todos al azar antes de repetir, y nunca dos seguidos', () => {
    const orders = new Set<string>(); const all = new Set<string>()
    for (let seed = 1; seed < 30; seed++) {
      const rnd = seeded(seed); const played: ChallengeId[] = []
      for (let i = 0; i < 12; i++) played.push(nextChallenge(rnd, played))
      expect(played[0]).toBe('all')
      played.forEach((c) => all.add(c))
      for (let i = 0; i < 12; i += 4) expect(new Set(played.slice(i, i + 4).map(kindOf)).size).toBe(4)
      played.slice(1).forEach((c, i) => expect(kindOf(c)).not.toBe(kindOf(played[i])))
      orders.add(played.join())
    }
    expect(orders.size).toBeGreaterThan(15)
    expect(all.size).toBe(CHALLENGE_IDS.length) // la caderita, unas veces con manos y otras con pies
  })
  /** Baila los cuatro retos de una ronda, cada uno en su lienzo, con una vuelta entre uno y otro. */
  const round = (seed: number, at: (t: number) => Partial<Body>, seconds: number) => {
    const sim = new Sim(20).calibrate(); const p = new Painting(1.3, RULES, seeded(seed))
    const seen: { challenge: ChallengeId; brushes: Set<Brush>; changed: boolean }[] = []
    const add = (e: { challenge: ChallengeId }) => seen.push({ challenge: e.challenge, brushes: new Set(), changed: false })
    p.on('picture', add)
    p.on('dab', (d) => seen.at(-1)!.brushes.add(d.brush)); sim.bus.on('throw', (t) => p.throw(t)); p.start()
    for (let n = 0; n < 4; n++) { for (let t = 0; t < seconds; t += 0.05) { sim.run(49.9, () => at(t)); p.update(0.05) } const now = seen.at(-1)!; now.changed = p.turn(); if (!now.changed) break }
    return seen.slice(0, 4)
  }
  it('solo pintan las partes del reto', () => {
    for (const { challenge, brushes } of round(3, (t) => ({ ...explore(t), sway: 0.05 * Math.sin(t * 5), nod: 0.05 * Math.sin(t * 4) }), 15)) {
      expect([...brushes].sort(), challenge).toEqual([...CHALLENGES[challenge]].sort())
    }
  })
  it('en todos los retos basta bailar un rato corto para que la vuelta cambie de cuadro', () => {
    for (const seed of [1, 2, 3]) for (const seen of round(seed, (t) => ({ ...explore(t), sway: 0.05 * Math.sin(t * 5) }), 8)) expect(seen.changed, seen.challenge).toBe(true)
  })
  const on = { colors: true, challenge: true }; const off = { colors: false, challenge: false }
  it('por defecto la insignia cambia los colores, y el lienzo nuevo, el reto', () => {
    const p = new Painting(1.2, RULES, seeded(5)); const log: unknown[] = []
    p.on('badge', (e) => log.push(['insignia', e.change])); p.on('picture', (e) => log.push(['lienzo', e.change])); p.start(); scribble(p, 0.3)
    const before = [p.covered, p.number, p.challenge]
    p.win('clap')
    expect([p.covered, p.number, p.challenge]).toEqual(before) // sin borrar ni apagar nada
    expect(p.turn()).toBe(true)
    expect(p.challenge).not.toBe('all')
    expect(log).toEqual([['lienzo', on], ['insignia', { colors: true, challenge: false }], ['lienzo', { colors: false, challenge: true }]])
  })
  it.each([[on, off], [off, on], [on, on], [off, off]])('se puede escoger qué cambia con la insignia %o y con el lienzo %o', (badge, canvas) => {
    const p = new Painting(1.2, RULES, seeded(5), { badge, canvas }); p.start()
    for (let n = 0; n < 5; n++) {
      let was = p.challenge
      for (const id of BADGES) { p.win(id); expect(p.challenge !== was).toBe(badge.challenge); was = p.challenge }
      scribble(p, 0.4)
      expect(p.turn()).toBe(true)
      expect(p.challenge !== was).toBe(canvas.challenge)
    }
  })
  it('cambiar de reto a mitad de cuadro no lo da por lleno ni lo vacía', () => {
    for (let seed = 1; seed < 12; seed++) {
      const p = new Painting(1.2, RULES, seeded(seed), { badge: on, canvas: on }); const fills: number[] = []; let full = 0
      p.on('fill', (v) => fills.push(v)); p.on('full', () => full++); p.start(); scribble(p, 0.25)
      const [half] = fills.slice(-1)
      expect(half).toBeLessThan(0.7)
      p.win('clap'); p.update(0.1)
      expect(full).toBe(0)
      touch(p, PARTS.find((b) => p.active(b))!, 0, 0.8)
      expect(Math.abs(fills.at(-1)! - half)).toBeLessThan(0.1)
      expect(p.enough).toBe(true)
    }
  })
  it('hasta sin moverse del sitio: con meneos y patadas pequeñas también se llega', () => {
    for (const challenge of CHALLENGE_IDS) {
      const sim = new Sim(20).calibrate(); const p = new Painting(1.3, RULES, seeded(2)); p.start(); p.challenge = challenge
      sim.bus.on('throw', (t) => p.throw(t))
      for (let t = 0; t < 20; t += 0.05) sim.run(49.9, () => ({ armL: 0.25 + 0.2 * Math.sin(t * 3), armR: 0.25 + 0.2 * Math.sin(t * 2.3), kickL: 0.15 * Math.max(0, Math.sin(t * 2)), kickR: 0.15 * Math.max(0, -Math.sin(t * 2)), sway: 0.05 * Math.sin(t * 5) }))
      expect(p.turn(), challenge).toBe(true)
    }
  })
})

describe('solo esponjas', () => {
  it('bailar solo pinta con las seis esponjas: nada sale por su cuenta', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const dabs: Dab[] = []
    p.on('dab', (d) => dabs.push(d))
    for (let t = 0; t < 12; t += 0.05) { sim.run(49.9, () => ({ ...explore(t), sway: 0.05 * Math.sin(t * 6), nod: 0.05 * Math.sin(t * 5) })); p.update(0.05) }
    for (const brush of ['handL', 'handR', 'footL', 'footR', 'hip', 'head']) expect(dabs.some((d) => d.brush === brush), brush).toBe(true)
  })
})

describe('cuadros', () => {
  it('nunca cambia solo: la vuelta guarda el cuadro tal cual y empieza otro vacío en el acto', () => {
    const p = new Painting()
    const log: string[] = []
    let covered = 0
    p.on('completed', () => { log.push('guardado'); expect(p.covered).toBe(covered) })
    p.on('picture', (e) => log.push(`cuadro ${e.number}`))
    p.on('full', () => log.push('lleno'))
    p.start()
    scribble(p, 0.9)
    for (let t = 0; t < 60; t += 0.1) p.update(0.1)
    expect(log).toEqual(['cuadro 1', 'lleno', 'lleno', 'lleno']) // lo recuerda sin insistir
    covered = p.covered
    expect(p.turn()).toBe(true)
    expect(log.slice(4)).toEqual(['guardado', 'cuadro 2'])
    expect(p.covered).toBe(0)
    touch(p, PARTS.find((b) => p.active(b))!, 0, 0.8)
    expect(p.covered).toBeGreaterThan(0)
  })
  it('una vuelta con el cuadro casi vacío no lo cambia ni borra nada', () => {
    const p = new Painting(); let soon = 0
    p.on('soon', () => soon++); p.start(); scribble(p, 0.05)
    const before = p.covered
    expect(p.turn()).toBe(false)
    expect([p.number, p.covered, soon]).toEqual([1, before, 1])
    scribble(p, 0.25)
    expect(p.turn()).toBe(true)
  })
  it('al acabar la canción el cuadro a medias se guarda tal cual, sin rellenarlo', () => {
    const end = (p: Painting) => {
      const out: boolean[] = []
      let dabs = 0
      const before = p.covered
      p.on('finished', (e) => out.push(e.keep)); p.on('dab', () => dabs++); p.on('completed', () => dabs++)
      p.finish(); p.finish()
      expect([out.length, dabs, p.covered]).toEqual([1, 0, before])
      return out[0]
    }
    const quiet = new Painting(); quiet.start()
    expect(end(quiet)).toBe(false) // no pintó nada
    const first = new Painting(); first.start(); touch(first, 'handL', 0, 0.8)
    expect(end(first)).toBe(true) // el único, por poco que sea
    const p = new Painting(); p.start(); scribble(p, 0.5); p.turn(); p.challenge = 'all'
    touch(p, PARTS.find((b) => p.active(b))!, 0, 0.8)
    expect(end(p)).toBe(false) // recién empezado
    // Unos pocos trazos sueltos al final no son un cuadro; uno a medias, sí.
    const some = (n: number) => { const q = new Painting(); q.start(); scribble(q, 0.5); q.turn(); q.challenge = 'all'; scribble(q, n); return q }
    expect(end(some(0.04))).toBe(false)
    expect(end(some(0.35))).toBe(true)
    const showing = new Painting(); showing.start(); scribble(showing, 0.5); showing.turn(); showing.challenge = 'all'
    expect(end(showing)).toBe(false) // recién cambiado: ya está guardado, y el nuevo está vacío
  })
  it('lo pintado cuando la música ya había parado no convierte los restos en un cuadro', () => {
    const run = (late: number) => {
      const p = new Painting(); let keep = false
      p.on('finished', (e) => { keep = e.keep }); p.start(); scribble(p, 0.5); p.turn()
      for (let t = 0; t < 9; t += 0.1) { scribble(p, Math.min(0.4, t / 15)); p.update(0.1) }
      expect(p.covered).toBeGreaterThan(RULES.challenge.all.keepFrom)
      p.finish(late)
      return keep
    }
    expect(run(0)).toBe(true)
    expect(run(8.5)).toBe(false)
  })
})

describe('colores', () => {
  it.each(PALETTE_IDS)('%s: seis partes, seis colores y seis patrones distintos, y cambia cada vez', (id) => {
    const rnd = seeded(5)
    const a = makeOutfit(id, rnd)
    for (const k of ['color', 'pattern'] as const) expect(new Set(Object.values(a).map((s) => s[k])).size).toBe(6)
    for (const s of Object.values(a)) expect(s.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(makeOutfit(id, rnd)).not.toEqual(a)
  })
  it('la rueda da todos los colores, y hasta los más oscuros se ven sobre el cuadro', () => {
    expect([wheelColor(0, 1, 1), wheelColor(120, 1, 1), wheelColor(200, 0, 1)]).toEqual(['#ff0000', '#00ff00', '#ffffff'])
    for (let h = 0; h < 360; h += 15) for (const s of [0, 0.5, 1]) for (const l of [0.35, 1]) {
      const c = wheelColor(h, s, l); const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
      expect(c).toMatch(/^#[0-9a-f]{6}$/); expect(r * 0.3 + g * 0.59 + b * 0.11).toBeGreaterThan(60)
    }
  })
  it('la paleta propia usa solo los colores escogidos, repartidos por igual', () => {
    for (const mine of [['#ff4b4b'], ['#ff4b4b', '#3d6bff'], ['#ff4b4b', '#3d6bff', '#ffffff'], [0, 60, 120, 180, 240, 300].map((h) => wheelColor(h, 1, 1))]) {
      const used = Object.values(makeOutfit('mine', seeded(3), mine)).map((s) => s.color)
      for (const c of mine) expect(used.filter((u) => u === c).length).toBe(6 / mine.length)
    }
  })
})

describe('a tiempo con la música', () => {
  const paint = (onBeat: boolean) => {
    const p = new Painting(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d)); p.start()
    p.throw({ brush: 'handR', x: 0, up: 0.5, from: { x: -0.2, up: 0.5 } }, onBeat)
    return { covered: p.covered, dab: dabs[0] }
  }
  it('en el golpe pinta más; fuera, igual que sin música propia', () => {
    expect(paint(false).covered).toBeGreaterThan(0)
    expect(paint(true).dab.radius).toBeCloseTo(paint(false).dab.radius * RULES.onBeat)
    expect(paint(true).covered).toBeGreaterThan(paint(false).covered)
    expect(paint(true).dab.onBeat).toBe(true)
  })
})

describe('trazos', () => {
  const setup = () => { const p = new Painting(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d)); p.start(); return { p, dabs } }
  it('un gesto seguido deja un trazo sin huecos que sigue su camino', () => {
    const { p, dabs } = setup()
    p.throw({ brush: 'handR', x: -0.1, up: 0.5, from: { x: -0.3, up: 0.5 } })
    const one = p.covered
    p.update(0.1)
    p.throw({ brush: 'handR', x: 0.3, up: 0.5 })
    expect(dabs[1].trail.at(-1)).toEqual({ x: dabs[0].x, y: dabs[0].y })
    expect(p.covered).toBeGreaterThan(one * 2.5) // el doble de largo, y más grueso
  })
  it('no une gestos separados en el tiempo ni partes distintas', () => {
    const { p, dabs } = setup()
    touch(p, 'handR', 0, 0.5)
    p.throw({ brush: 'handL', x: 0.1, up: 0.5 }) // otra parte, sin empezar trazo
    p.update(1)
    p.throw({ brush: 'handR', x: 0.1, up: 0.5 }) // tarde: el trazo ya acabó
    expect(dabs.map((d) => d.brush)).toEqual(['handR'])
    touch(p, 'handR', 0.5, 0.5)
    expect(dabs[1].trail).toHaveLength(1) // empieza de cero
  })
})
