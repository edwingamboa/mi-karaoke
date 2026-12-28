import { describe, expect, it } from 'vitest'
import type { Brush, Movement } from '../src/bailar/body/types'
import { RULES } from '../src/bailar/rules/config'
import { FIGURES } from '../src/bailar/rules/figures'
import { Painting, type Dab } from '../src/bailar/rules/painting'
import { makeOutfit, PALETTE_IDS, SWATCHES } from '../src/bailar/visuals/outfit'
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
  sim.bus.on('movement', (m) => p.move(m))
  p.on('completed', () => done.push(t))
  p.on('stuck', () => { stuck++ })
  p.start()
  for (; t < seconds; t += 1 / fps) { sim.run(1000 / fps - 0.01, () => at(t)); p.update(1 / fps) }
  return { p, sim, done, stuck }
}
/** Una pincelada corta en un punto (en -1…1). */
const touch = (p: Painting, brush: Brush, x: number, up: number) => p.throw({ brush, x, up, power: 1, from: { x: x - 0.02, up } })
const BRUSHES = Object.keys(RULES.span) as Brush[]
/** Pinta por todas las zonas (o solo con esas partes) mientras `go`. */
const scribble = (p: Painting, go: () => boolean, brushes = BRUSHES, from = 0) => {
  for (let i = from; i < 30000 && go(); i++) {
    const b = brushes[i % brushes.length]
    const [l, r, low, high] = RULES.span[b]
    touch(p, b, l + ((i % 61) / 60) * (r - l), b === 'hip' ? (i % 53) / 52 : low + ((i % 53) / 52) * (high - low))
  }
}
const fillAll = (p: Painting) => { const n = p.number; scribble(p, () => p.number === n) }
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
  ])('explorando con todo el cuerpo se llenan varios cuadros, cada vez más difíciles (%s)', (_n, base, fps) => {
    const { done } = dance((s) => explore(s, base), { base, fps })
    expect(done.length).toBeGreaterThanOrEqual(3)
    expect(done[0]).toBeGreaterThan(5)
    expect(done[0]).toBeLessThan(45)
    const took = (i: number) => done[i] - done[i - 1]
    expect(took(1)).toBeGreaterThan(done[0])
    expect(took(2)).toBeGreaterThan(took(1))
  })
  it.each<[string, (s: number) => Partial<Body>]>([
    ['un brazo', (s) => ({ armL: swing(s) })],
    ['agacharse', (s) => ({ squat: 0.25 * bump((s / 2) % 1) })],
  ])('repetir solo %s no basta', (_n, at) => {
    const { p, done } = dance(at, { seconds: 120 })
    expect(done).toEqual([])
    expect(p.covered).toBeGreaterThan(0.02)
    expect(p.covered).toBeLessThan(0.65)
  })
  it('solo con los brazos se tarda mucho más que con todo el cuerpo', () => {
    const { done } = dance((s) => ({ armL: swing(s), armR: swing(s, 3.1) }), { seconds: 60 })
    expect(done).toEqual([])
  })
  it('la fuerza cambia el grosor, no el sitio ni la forma del trazo', () => {
    const draw = (ms: number) => {
      const sim = new Sim(30).calibrate(); const p = new Painting(); const out: Dab[] = []
      p.on('dab', (d) => { if (d.brush === 'handL') out.push(d) }); p.start()
      sim.bus.on('throw', (t) => p.throw(t))
      for (let i = 0; i < 4; i++) sim.run(ms, (k) => ({ armL: 0.05 + 0.42 * bump(k) }))
      return { thick: Math.max(...out.map((d) => d.radius / RULES.levels[0].radius)), dabs: out }
    }
    const [soft, hard] = [draw(1800), draw(600)]
    expect(soft.thick).toBeLessThan(1.15)
    expect(hard.thick).toBeGreaterThan(1.3)
    expect(hard.thick).toBeLessThanOrEqual(RULES.strong)
    // el rápido pasa por donde pasó el lento
    for (const d of hard.dabs) expect(Math.min(...soft.dabs.map((e) => Math.hypot(d.x - e.x, d.y - e.y)))).toBeLessThan(0.14)
  })
  it('un gesto seguido es una pincelada seguida: sin puntos sueltos ni saltos', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const dabs: Dab[] = []
    p.on('dab', (d) => { if (d.brush === 'handR') dabs.push(d) })
    sim.run(700, (k) => ({ armR: 0.05 + 0.42 * k })).run(500, () => ({ armR: 0.47 }))
    expect(dabs.length).toBeGreaterThan(8)
    for (const [i, d] of dabs.entries()) {
      const from = d.trail!.at(-1)!
      if (i) expect([from.x, from.y]).toEqual([dabs[i - 1].x, dabs[i - 1].y]) // cada tramo sigue al anterior
      expect(Math.hypot(d.x - from.x, d.y - from.y)).toBeLessThan(0.3)
    }
    // y sin principio no deja nada: solo se apoya el pincel
    const before = dabs.length
    p.update(5); p.throw({ brush: 'handR', x: 0.5, up: 0.5 })
    expect(dabs.length).toBe(before)
  })
  it.each([[20, {}], [15, CHILD]] as [number, Partial<Body>][])('no quedan puntos sueltos: toda pincelada tiene su largo (%i por segundo)', (fps, base) => {
    const { sim } = dance((s) => explore(s, base), { seconds: 40, fps, base })
    const starts = sim.throws.filter((t) => t.from)
    expect(starts.length).toBeGreaterThan(20)
    for (const t of starts) expect(Math.hypot(t.x - t.from!.x, t.up - t.from!.up)).toBeGreaterThan(0.25)
  })
  it('subir el brazo estirado dibuja un arco dentro del cuadro, no una raya en el borde', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const dabs: Dab[] = []; p.on('dab', (d) => { if (d.brush === 'handR') dabs.push(d) })
    sim.run(1200, (k) => ({ armR: 0.05 + 0.42 * k }))
    expect(Math.max(...dabs.map((d) => d.x))).toBeGreaterThan(0.85)
    for (const d of dabs) expect(Math.max(d.x, d.y, 1 - d.y)).toBeLessThan(0.98)
  })
  it('un salto del detector no pinta', () => {
    const s = new Sim().calibrate()
    s.run(250, () => ({ x: 0.95 })).run(250, () => ({ x: 0.05 }))
    expect(s.throws).toEqual([])
  })
  it.each<[string, Brush, (k: number) => Partial<Body>, [number, number]]>([
    // Destino en el cuadro (0–1). Su izquierda pinta la izquierda, como en un espejo.
    ['brazo izquierdo en cruz → borde izquierdo de su zona', 'handL', (k) => ({ armL: 0.05 + 0.2 * k }), [0.02, 0.2]],
    ['brazo derecho en cruz → borde derecho de su zona', 'handR', (k) => ({ armR: 0.05 + 0.2 * k }), [0.98, 0.2]],
    ['brazo arriba → arriba', 'handR', (k) => ({ armR: 0.25 + 0.25 * k }), [0.68, 0.02]],
    ['brazo en diagonal hacia abajo → abajo de su zona', 'handL', (k) => ({ armL: 0.4 - 0.275 * k }), [0.04, 0.42]],
    ['patada al lado → lado, abajo', 'footR', (k) => ({ kickR: 0.42 * k }), [0.98, 0.82]],
  ])('la luz va hacia donde apunta: %s', (_n, brush, at, [x, y]) => {
    const sim = new Sim(30).calibrate(at(0))
    const p = new Painting(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d)); p.start()
    sim.bus.on('throw', (t) => p.throw(t))
    sim.run(260, at).run(300, () => at(1))
    const nearest = Math.min(...dabs.filter((d) => d.brush === brush).map((d) => Math.hypot(d.x - x, d.y - y)))
    expect(nearest).toBeLessThan(0.12)
  })
  it.each([[20, {}], [15, CHILD]] as [number, Partial<Body>][])('un meneo de cadera normal pinta a los dos lados (%i por segundo)', (fps, base) => {
    const { p, sim } = dance((s) => ({ ...base, sway: 0.05 * Math.sin(s * 5) }), { seconds: 10, fps, base })
    const hips = sim.throws.filter((t) => t.brush === 'hip')
    expect(hips.length).toBeGreaterThan(15)
    expect(sim.throws.every((t) => t.brush === 'hip')).toBe(true)
    expect(Math.min(...hips.map((t) => t.x))).toBeLessThan(-0.2)
    expect(Math.max(...hips.map((t) => t.x))).toBeGreaterThan(0.2)
    expect(p.covered).toBeGreaterThan(0.02)
  })
})

describe('cuadros', () => {
  it('al llenarse se completan los huecos y sigue otro vacío en el acto, sin cortar el baile', () => {
    const p = new Painting()
    const log: string[] = []
    p.on('completed', (e) => { log.push('lleno'); expect(e.rest.length).toBeGreaterThan(0); expect(p.covered).toBeGreaterThan(0.9) })
    p.on('picture', (e) => log.push(`cuadro ${e.number}`))
    p.start()
    fillAll(p)
    expect(log).toEqual(['cuadro 1', 'lleno', 'cuadro 2'])
    expect(p.covered).toBe(0)
    touch(p, 'handL', 0, 0.8)
    expect(p.covered).toBeGreaterThan(0)
  })
  it('cualquier parte pinta igual en cualquier sitio, en todos los niveles', () => {
    const p = new Painting()
    const dabs: Dab[] = []
    p.on('dab', (d) => dabs.push(d))
    p.start()
    for (let level = 1; level <= 3; level++) {
      dabs.length = 0
      for (const [brush, up] of [['handL', -0.9], ['footL', 0.9], ['hip', 0], ['head', -0.5]] as [Brush, number][]) touch(p, brush, 0, up)
      expect(new Set(dabs.map((d) => d.strength))).toEqual(new Set([1]))
      fillAll(p)
    }
  })
  it('la pista señala una zona vacía y con la parte del cuerpo que toca', () => {
    const p = new Painting()
    let zone = ''
    let brush = ''
    p.on('guide', (g) => { zone = g?.zone ?? ''; brush = g?.brush ?? '' })
    p.start()
    // todo menos el pie derecho
    let n = 0
    scribble(p, () => n++ < 9000 && p.covered < 0.6, BRUSHES.filter((b) => b !== 'footR'))
    p.update(1)
    expect([zone, brush]).toEqual(['bottomRight', 'footR'])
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
    const p = new Painting(); p.start(); fillAll(p)
    touch(p, 'handL', 0, 0.8)
    expect(end(p)).toBe(false) // recién empezado
    // Unos pocos trazos sueltos al final no son un cuadro; uno a medias, sí.
    const some = (n: number) => { const q = new Painting(); q.start(); fillAll(q); scribble(q, () => q.covered < n); return q }
    expect(end(some(0.1))).toBe(false)
    expect(end(some(0.35))).toBe(true)
    const showing = new Painting(); showing.start(); fillAll(showing)
    expect(end(showing)).toBe(false) // recién lleno: ya está guardado, y el nuevo está vacío
  })
  it('cada movimiento dibuja su figura, poco a poco, dentro del cuadro y sin pasarse', () => {
    const shapes = new Map<string, Dab[]>()
    for (const m of Object.keys(FIGURES) as Movement[]) {
      const p = new Painting(1.4, RULES, seeded(5)); const out: Dab[] = []
      p.on('dab', (d) => out.push(d)); p.start()
      expect(p.move(m)).toBe(true)
      expect(out).toEqual([])
      for (let t = 0; t < 1; t += 0.05) p.update(0.05)
      expect(p.covered, m).toBeGreaterThan(0.02)
      expect(p.covered, m).toBeLessThan(0.2)
      for (const d of out) { expect(d.trail!.length).toBeGreaterThan(0); expect(Math.min(d.x, d.y, 1 - d.x, 1 - d.y), m).toBeGreaterThanOrEqual(0) }
      shapes.set(m, out)
    }
    const all = (m: string, f: (d: Dab) => boolean) => shapes.get(m)!.every(f)
    expect(all('left', (d) => d.x < 0.5)).toBe(true)
    expect(all('right', (d) => d.x > 0.5)).toBe(true)
    expect(all('hips', (d) => d.y > RULES.zones.middle && d.y < RULES.zones.bottom)).toBe(true)
    expect(all('squat', (d) => d.y > 0.4)).toBe(true)
  })
  it('las figuras buscan sitio vacío y no se amontonan', () => {
    const p = new Painting(1.4, RULES, seeded(2)); p.start()
    expect([p.move('wave'), p.move('jump')]).toEqual([true, false])
    for (let t = 0; t < 2; t += 0.05) p.update(0.05)
    expect(p.move('wave')).toBe(false) // repetir descansa más que variar
    for (let t = 0; t < 3; t += 0.05) p.update(0.05)
    const one = p.covered
    expect(p.move('wave')).toBe(true)
    for (let t = 0; t < 1.3; t += 0.05) p.update(0.05)
    expect(p.covered).toBeGreaterThan(one * 1.6)
  })
  it('la cadera pinta a la altura de la cadera del personaje', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    p.hipLine = 0.7
    const ys: number[] = []
    p.on('dab', (d) => { if (d.brush === 'hip') ys.push(d.y) })
    sim.run(20000, (k) => ({ sway: 0.05 * Math.sin(k * 100) }))
    for (const y of ys.slice(0, 5)) expect(Math.abs(y - 0.7)).toBeLessThan(0.05)
    // y al llenarse esa franja, sube a la siguiente en vez de repasar la misma
    expect(Math.min(...ys)).toBeLessThan(0.62)
  })
  it('cada parte pinta solo en su zona: ninguna tapa lo de otra', () => {
    const { p, sim } = dance(() => ({}), { seconds: 0 })
    const { left, right, middle, bottom } = RULES.zones
    const seen = new Set<Brush>()
    p.on('dab', (d) => {
      seen.add(d.brush)
      const row = d.y < middle ? 0 : d.y < bottom ? 1 : 2
      const col = d.x < left ? 0 : d.x < right ? 1 : 2
      expect(row, d.brush).toBe(d.brush === 'hip' ? 1 : d.brush.startsWith('foot') ? 2 : 0)
      if (row === 0) expect(['handL', 'head', 'handR'][col]).toBe(d.brush)
    })
    for (let t = 0; t < 40; t += 0.05) { sim.run(49.9, () => ({ ...explore(t), sway: 0.05 * Math.sin(t * 5), turn: t % 10 < 1.2 ? (t % 10) / 1.2 : 0 })); p.update(0.05) }
    expect(seen.size).toBe(6)
  })
  it('lo pintado cuando la música ya había parado no convierte los restos en un cuadro', () => {
    const run = (late: number) => {
      const p = new Painting(); let keep = false
      p.on('finished', (e) => { keep = e.keep }); p.start(); fillAll(p)
      for (let t = 0; t < 9; t += 0.1) { let n = 0; scribble(p, () => n++ < 25, BRUSHES, Math.round(t * 250)); p.update(0.1) }
      expect(p.covered).toBeGreaterThan(RULES.keepFrom)
      p.finish(late)
      return keep
    }
    expect(run(0)).toBe(true)
    expect(run(8.5)).toBe(false)
  })
  it('en pausa (sin update) nada cambia', () => {
    const p = new Painting(); p.start(); p.move('wave')
    p.update(0)
    expect(p.covered).toBe(0)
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
  it('la paleta propia usa solo los colores escogidos, repartidos por igual', () => {
    for (const mine of [['#ff4b4b'], ['#ff4b4b', '#3d6bff'], ['#ff4b4b', '#3d6bff', '#ffffff'], Object.values(SWATCHES).slice(0, 6)]) {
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
    expect(dabs[1].trail!.at(-1)).toEqual({ x: dabs[0].x, y: dabs[0].y })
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
