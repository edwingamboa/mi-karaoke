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
    expect(p.covered).toBeGreaterThan(0.05)
    expect(p.covered).toBeLessThan(0.5)
  })
  it('un salto del detector no pinta', () => {
    const s = new Sim().calibrate()
    s.run(250, () => ({ x: 0.95 })).run(250, () => ({ x: 0.05 }))
    expect(s.throws).toEqual([])
  })
  it('en espejo: su izquierda pinta la izquierda, y las esquinas se alcanzan', () => {
    const { p, sim } = dance((s) => ({ x: 0.5 + 0.05 * Math.min(1, s), armL: Math.min(0.38, 0.1 + s * 0.3) }), { seconds: 1.5 })
    const last = sim.throws.filter((t) => t.brush === 'handL').at(-1)!
    expect(last.x).toBeLessThan(-0.25)
    expect(last.up).toBeGreaterThan(1)
    expect(p.covered).toBeGreaterThan(0)
  })
})

describe('cuadros', () => {
  const fillAll = (p: Painting) => { for (let i = 0; i < 4000 && !p.isShowing; i++) p.throw({ brush: (['handL', 'footL'] as Brush[])[i % 2], x: ((i % 23) / 11 - 1) * 0.6, up: ((i % 17) / 16) * 1.2 }) }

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
  it('desde el tercero, abajo pintan mejor los pies y arriba las manos', () => {
    const p = new Painting()
    const dabs: Dab[] = []
    p.on('dab', (d) => dabs.push(d))
    p.start()
    const strength = (brush: Brush, up: number) => { p.throw({ brush, x: 0, up }); return dabs.at(-1)!.strength }
    expect(strength('handL', 0)).toBe(1)
    for (let i = 0; i < 2; i++) { fillAll(p); p.update(RULES.show + 0.1) }
    expect(p.number).toBe(3)
    expect([strength('footL', 0), strength('handL', 1.1), strength('handL', 0.6)]).toEqual([1, 1, 1])
    expect(strength('handL', 0)).toBe(RULES.wrongPart)
  })
  it('la pista señala una zona vacía y con la parte del cuerpo que toca', () => {
    const p = new Painting()
    let zone = ''
    let brush = ''
    p.on('guide', (g) => { zone = g?.zone ?? ''; brush = g?.brush ?? '' })
    p.start()
    // todo menos la esquina de abajo a la derecha
    for (let i = 0; i < 900; i++) { const x = (i % 30) / 29; const y = Math.floor(i / 30) / 29; if (!(x > 0.42 && y > 0.42) && !p.isShowing) p.throw({ brush: 'head', x: (x - 0.5) * 0.9, up: ((0.94 - y) / 0.9) * 1.1 }) }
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
    const showing = new Painting(); showing.start(); fillAll(showing)
    expect(end(showing)).toBe(true)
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
