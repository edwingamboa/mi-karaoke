import { describe, expect, it } from 'vitest'
import type { Brush } from '../src/bailar/body/types'
import { RULES } from '../src/bailar/rules/config'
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
    expect(done[0]).toBeLessThan(30)
    const took = (i: number) => done[i] - done[i - 1] - RULES.show
    expect(took(1)).toBeGreaterThan(done[0])
    expect(took(2)).toBeGreaterThan(took(1))
  })
  it.each<[string, (s: number) => Partial<Body>]>([
    ['un brazo', (s) => ({ armL: swing(s) })],
    ['los dos brazos', (s) => ({ armL: swing(s), armR: swing(s, 3.1) })],
    ['agacharse', (s) => ({ squat: 0.25 * bump((s / 2) % 1) })],
  ])('repetir solo %s no basta', (_n, at) => {
    const { p, done } = dance(at, { seconds: 120 })
    expect(done).toEqual([])
    expect(p.covered).toBeGreaterThan(0.02)
    expect(p.covered).toBeLessThan(0.65)
  })
  it('un gesto normal pinta fino y uno fuerte, más grueso, sin cambios bruscos', () => {
    const widths = (ms: number) => {
      const sim = new Sim(30).calibrate(); const p = new Painting(); const out: number[] = []
      p.on('dab', (d) => { if (d.brush === 'handL' && d.trail) out.push(d.radius / RULES.levels[0].radius) }); p.start()
      sim.bus.on('throw', (t) => p.throw(t))
      for (let i = 0; i < 4; i++) sim.run(ms, (k) => ({ armL: 0.05 + 0.42 * bump(k) }))
      return out
    }
    const [soft, hard] = [widths(1800), widths(550)]
    expect(Math.max(...soft)).toBeLessThan(1.15)
    expect(Math.max(...hard)).toBeGreaterThan(1.6)
    expect(Math.max(...hard)).toBeLessThanOrEqual(RULES.strong)
  })
  it('un salto del detector no pinta', () => {
    const s = new Sim().calibrate()
    s.run(250, () => ({ x: 0.95 })).run(250, () => ({ x: 0.05 }))
    expect(s.throws).toEqual([])
  })
  it.each<[string, Brush, (k: number) => Partial<Body>, [number, number]]>([
    // Destino en el cuadro (0–1). Su izquierda pinta la izquierda, como en un espejo.
    ['brazo izquierdo en cruz → lado izquierdo, a media altura', 'handL', (k) => ({ armL: 0.05 + 0.2 * k }), [0, 0.5]],
    ['brazo derecho en cruz → lado derecho, a media altura', 'handR', (k) => ({ armR: 0.05 + 0.2 * k }), [1, 0.5]],
    ['brazo arriba → arriba', 'handR', (k) => ({ armR: 0.25 + 0.25 * k }), [0.5, 0]],
    ['brazo en diagonal hacia abajo → esquina de abajo', 'handL', (k) => ({ armL: 0.4 - 0.275 * k }), [0, 1]],
    ['patada al lado → lado, no solo abajo', 'footR', (k) => ({ kickR: 0.42 * k }), [1, 0.55]],
  ])('la luz va hacia donde apunta: %s', (_n, brush, at, [x, y]) => {
    const sim = new Sim(30).calibrate(at(0))
    const p = new Painting(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d)); p.start()
    sim.bus.on('throw', (t) => p.throw(t))
    sim.run(260, at).run(300, () => at(1))
    const nearest = Math.min(...dabs.filter((d) => d.brush === brush).map((d) => Math.hypot(d.x - x, d.y - y)))
    expect(nearest).toBeLessThan(0.2)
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
  const fillAll = (p: Painting) => { for (let i = 0; i < 4000 && !p.isShowing; i++) p.throw({ brush: (['handL', 'footL'] as Brush[])[i % 2], x: (i % 23) / 11 - 1, up: (i % 17) / 8 - 1 }) }

  it('al llenarse, el panda tapa los huecos, se mira un rato y empieza otro vacío', () => {
    const p = new Painting()
    let rest: Dab[] = []
    p.on('completed', (e) => { rest = e.rest })
    p.start()
    fillAll(p)
    expect(p.isShowing).toBe(true)
    expect(rest.length).toBeGreaterThan(0)
    expect(p.covered).toBeGreaterThan(0.9)
    const before = p.covered
    p.throw({ brush: 'handL', x: 0, up: 1 })
    expect(p.covered).toBe(before)
    p.update(RULES.show + 0.1)
    expect(p.number).toBe(2)
    expect(p.covered).toBe(0)
  })
  it('cualquier parte pinta igual en cualquier sitio, en todos los niveles', () => {
    const p = new Painting()
    const dabs: Dab[] = []
    p.on('dab', (d) => dabs.push(d))
    p.start()
    for (let level = 1; level <= 3; level++) {
      dabs.length = 0
      for (const [brush, up] of [['handL', -0.9], ['footL', 0.9], ['hip', 0], ['head', -0.5]] as [Brush, number][]) p.throw({ brush, x: 0, up })
      expect(new Set(dabs.map((d) => d.strength))).toEqual(new Set([1]))
      fillAll(p); p.update(RULES.show + 0.1)
    }
  })
  it('la pista señala una zona vacía y con la parte del cuerpo que toca', () => {
    const p = new Painting()
    let zone = ''
    let brush = ''
    p.on('guide', (g) => { zone = g?.zone ?? ''; brush = g?.brush ?? '' })
    p.start()
    // todo menos la esquina de abajo a la derecha
    for (let i = 0; i < 900; i++) { const x = (i % 30) / 29; const y = Math.floor(i / 30) / 29; if (!(x > 0.42 && y > 0.42) && !p.isShowing) p.throw({ brush: 'head', x: x * 2 - 1, up: 1 - y * 2 }) }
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
    const first = new Painting(); first.start(); first.throw({ brush: 'handL', x: 0, up: 1 })
    expect(end(first)).toBe(true) // el único, por poco que sea
    const p = new Painting(); p.start(); fillAll(p)
    p.update(RULES.show + 0.1)
    p.throw({ brush: 'handL', x: 0, up: 1 })
    expect(end(p)).toBe(false) // recién empezado
    // Unos pocos trazos sueltos al final no son un cuadro; uno a medias, sí.
    const some = (n: number) => { const q = new Painting(); q.start(); fillAll(q); q.update(RULES.show + 0.1); for (let i = 0; i < 4000 && q.covered < n; i++) q.throw({ brush: 'handL', x: (i % 23) / 11 - 1, up: (i % 17) / 8 - 1 }); return q }
    expect(end(some(0.1))).toBe(false)
    expect(end(some(0.35))).toBe(true)
    const showing = new Painting(); showing.start(); fillAll(showing)
    expect(end(showing)).toBe(true)
  })
  it('una vuelta pinta una espiral por todos lados, y un lateral solo hacia el suyo', () => {
    const run = (m: 'spin' | 'left' | 'right') => {
      const p = new Painting(1.4, RULES, seeded(5)); const out: Dab[] = []
      p.on('dab', (d) => out.push(d)); p.start(); p.move(m)
      expect(out).toEqual([]) // se dibuja poco a poco, no de golpe
      for (let t = 0; t < 1.2; t += 0.05) p.update(0.05)
      return { out, covered: p.covered }
    }
    const { out, covered } = run('spin')
    for (const [x, y] of [[0, 0], [0, 1], [1, 0], [1, 1]]) expect(out.some((d) => d.x > 0.5 === !!x && d.y > 0.5 === !!y)).toBe(true)
    expect(covered).toBeGreaterThan(0.08)
    expect(covered).toBeLessThan(0.25)
    expect(run('left').out.every((d) => d.x < 0.5)).toBe(true)
    expect(run('right').out.every((d) => d.x > 0.5)).toBe(true)
  })
  it('lo pintado cuando la música ya había parado no convierte los restos en un cuadro', () => {
    const run = (late: number) => {
      const p = new Painting(); let keep = false
      p.on('finished', (e) => { keep = e.keep }); p.start(); fillAll(p); p.update(RULES.show + 0.1)
      for (let t = 0; t < 9; t += 0.1) { for (let i = 0; i < 2; i++) p.throw({ brush: 'handL', x: Math.sin(t * 9 + i * 2), up: Math.cos(t * 5 + i) }); p.update(0.1) }
      expect(p.covered).toBeGreaterThan(RULES.keepFrom)
      p.finish(late)
      return keep
    }
    expect(run(0)).toBe(true)
    expect(run(8.5)).toBe(false)
  })
  it('en pausa (sin update) nada cambia', () => {
    const p = new Painting(); p.start(); fillAll(p)
    p.update(0)
    expect(p.isShowing).toBe(true)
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
    p.throw({ brush: 'handR', x: 0, up: 0.5 }, onBeat)
    return { covered: p.covered, dab: dabs[0] }
  }
  it('en el golpe pinta más; fuera, igual que sin música propia', () => {
    const p = new Painting(); p.start(); p.throw({ brush: 'handR', x: 0, up: 0.5 })
    expect(paint(false).covered).toBe(p.covered)
    expect(paint(true).dab.radius).toBeCloseTo(paint(false).dab.radius * RULES.onBeat)
    expect(paint(true).covered).toBeGreaterThanOrEqual(p.covered)
    expect(paint(true).dab.onBeat).toBe(true)
  })
})

describe('trazos', () => {
  const setup = () => { const p = new Painting(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d)); p.start(); return { p, dabs } }
  it('un gesto seguido deja un trazo sin huecos que sigue su camino', () => {
    const { p, dabs } = setup()
    p.throw({ brush: 'handR', x: -0.15, up: 0.5 })
    const dot = p.covered
    p.update(0.1)
    p.throw({ brush: 'handR', x: 0.15, up: 0.5 })
    expect(dabs[0].trail).toEqual([])
    expect(dabs[1].trail).toEqual([{ x: dabs[0].x, y: dabs[0].y }])
    expect(p.covered).toBeGreaterThan(dot * 2.5) // dos puntos sueltos serían el doble
  })
  it('no une gestos separados en el tiempo ni partes distintas', () => {
    const { p, dabs } = setup()
    p.throw({ brush: 'handR', x: 0, up: 0.5 })
    p.throw({ brush: 'handL', x: 0.1, up: 0.5 })
    p.update(1)
    p.throw({ brush: 'handR', x: 0.1, up: 0.5 })
    expect(dabs.map((d) => d.trail)).toEqual([[], [], []])
  })
})
