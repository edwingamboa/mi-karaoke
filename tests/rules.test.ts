import { describe, expect, it } from 'vitest'
import type { Brush } from '../src/bailar/body/types'
import { RULES } from '../src/bailar/rules/config'
import { deal, DECK } from '../src/bailar/rules/deck'
import { FIGURES, isFigure } from '../src/bailar/rules/figures'
import { Painting, type Dab } from '../src/bailar/rules/painting'
import { makeOutfit, PALETTE_IDS, SWATCHES } from '../src/bailar/visuals/outfit'
import { bump, explore, seeded, Sim, type Body } from './helpers'

/** Con todos los trucos a la vez, para probar cada uno. */
const EVERY = () => DECK.flat()
const CHILD = { h: 0.5, floor: 0.85 }

/** Baila `seconds` con el detector de verdad y una persona simulada. */
function dance(at: (s: number) => Partial<Body>, { seconds = 200, fps = 20, base = {} as Partial<Body>, draw = EVERY as typeof deal } = {}) {
  const sim = new Sim(fps).calibrate(base)
  const p = new Painting(1.2, RULES, seeded(3), draw)
  const done: number[] = []
  let stuck = 0
  let t = 0
  sim.bus.on('throw', (x) => p.throw(x))
  sim.bus.on('movement', (m) => { if (m === 'spin') p.turn(); else if (isFigure(m)) p.move(m) })
  sim.bus.on('trick', (k) => p.trick(k))
  p.on('full', () => { if (done.length < p.number) done.push(t) })
  p.on('stuck', () => { stuck++ })
  p.start()
  for (; t < seconds; t += 1 / fps) { sim.run(1000 / fps - 0.01, () => at(t)); p.update(1 / fps) }
  return { p, sim, done, stuck }
}
/** Una pincelada corta en un punto (en -1…1). */
const touch = (p: Painting, brush: Brush, x: number, up: number) => p.throw({ brush, x, up, power: 1, from: { x: x - 0.02, up } })
/** Pinta rayas por todo el cuadro hasta cubrir esa parte. */
const scribble = (p: Painting, until: number) => { for (let i = 0; i < 3000 && p.covered < until; i++) touch(p, i % 2 ? 'handL' : 'footR', -0.8 + 1.6 * ((i * 0.7549) % 1), -0.8 + 1.6 * ((i * 0.5698) % 1)) }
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
    expect(p.covered).toBeGreaterThan(0.02)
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
    sim.run(700, (k) => ({ armR: 0.05 + 0.42 * k })).run(500, () => ({ armR: 0.47 }))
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
  it.each([[20, {}], [15, CHILD]] as [number, Partial<Body>][])('no quedan puntos sueltos: toda pincelada tiene su largo (%i por segundo)', (fps, base) => {
    const { sim } = dance((s) => explore(s, base), { seconds: 40, fps, base })
    const starts = sim.throws.filter((t) => t.from && t.brush !== 'hip' && t.brush !== 'head')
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
    ['brazo izquierdo en cruz → lado izquierdo, a media altura', 'handL', (k) => ({ armL: 0.05 + 0.2 * k }), [0.05, 0.5]],
    ['brazo derecho en cruz → lado derecho, a media altura', 'handR', (k) => ({ armR: 0.05 + 0.2 * k }), [0.95, 0.5]],
    ['brazo arriba → arriba', 'handR', (k) => ({ armR: 0.25 + 0.25 * k }), [0.5, 0.05]],
    ['brazo en diagonal hacia abajo → esquina de abajo', 'handL', (k) => ({ armL: 0.4 - 0.275 * k }), [0.12, 0.88]],
    ['patada al lado → lado, no solo abajo', 'footR', (k) => ({ kickR: 0.42 * k }), [0.92, 0.6]],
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

describe('sorteo de trucos', () => {
  it('cada cuadro trae uno de brazos, uno de cuerpo y uno de cabeza, cadera o pasos, sin repetir los del anterior', () => {
    const rnd = seeded(9); const seen = new Set<string>()
    let last: ReturnType<typeof deal> = []
    for (let i = 0; i < 200; i++) {
      const now = deal(rnd, last)
      expect(now.map((id, g) => DECK[g].includes(id))).toEqual([true, true, true])
      for (const id of now) { expect(last).not.toContain(id); seen.add(id) }
      if (last.includes('top')) expect(now).not.toContain('spring')
      last = now
    }
    expect(seen).toEqual(new Set(DECK.flat()))
  })
  it('girar cambia los trucos', () => {
    const p = new Painting(1.4, RULES, seeded(3)); const dealt: string[][] = []
    p.on('picture', (e) => dealt.push(e.tricks)); p.start(); scribble(p, 0.4); p.turn()
    expect(dealt.length).toBe(2)
    for (const id of dealt[1]) expect(dealt[0]).not.toContain(id)
  })
  it('lo que no tocó no hace efecto, pero sigue pintando con la esponja', () => {
    const looks = (only: ReturnType<typeof deal>) => {
      const { p, sim } = dance(() => ({}), { seconds: 0, draw: () => only })
      const dabs: Dab[] = []; const effects: string[] = []
      p.on('dab', (d) => dabs.push(d)); p.on('effect', (e) => effects.push(e))
      for (let t = 0; t < 12; t += 0.05) { sim.run(49.9, () => ({ ...explore(t), sway: 0.05 * Math.sin(t * 6), nod: 0.05 * Math.sin(t * 5) })); p.update(0.05) }
      return { dabs, effects }
    }
    const none = looks(['clap'])
    expect(none.effects).toEqual([])
    expect(none.dabs.every((d) => d.look === 'sponge' && !d.front)).toBe(true)
    for (const brush of ['handL', 'footR', 'hip', 'head']) expect(none.dabs.some((d) => d.brush === brush), brush).toBe(true)
    expect(new Set(looks(['tornado']).effects)).toEqual(new Set(['tornado']))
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
    touch(p, 'handL', 0, 0.8)
    expect(p.covered).toBeGreaterThan(0)
  })
  it('una vuelta con el cuadro casi vacío no lo cambia ni borra nada', () => {
    const p = new Painting(); let soon = 0
    p.on('soon', () => soon++); p.start(); scribble(p, 0.1)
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
    const p = new Painting(); p.start(); scribble(p, 0.5); p.turn()
    touch(p, 'handL', 0, 0.8)
    expect(end(p)).toBe(false) // recién empezado
    // Unos pocos trazos sueltos al final no son un cuadro; uno a medias, sí.
    const some = (n: number) => { const q = new Painting(); q.start(); scribble(q, 0.5); q.turn(); scribble(q, n); return q }
    expect(end(some(0.1))).toBe(false)
    expect(end(some(0.35))).toBe(true)
    const showing = new Painting(); showing.start(); scribble(showing, 0.5); showing.turn()
    expect(end(showing)).toBe(false) // recién cambiado: ya está guardado, y el nuevo está vacío
  })
  it('cada movimiento dibuja su figura, poco a poco, dentro del cuadro y sin pasarse', () => {
    const shapes = new Map<string, Dab[]>()
    for (const m of Object.keys(FIGURES) as (keyof typeof FIGURES)[]) {
      const p = new Painting(1.4, RULES, seeded(5), EVERY); const out: Dab[] = []
      p.on('dab', (d) => out.push(d)); p.start()
      expect(p.move(m)).toBe(true)
      expect(out).toEqual([])
      for (let t = 0; t < 1; t += 0.05) p.update(0.05)
      expect(p.covered, m).toBeGreaterThan(0.02)
      expect(p.covered, m).toBeLessThan(0.2)
      for (const d of out) { expect(d.trail.length).toBeGreaterThan(0); expect(Math.min(d.x, d.y, 1 - d.x, 1 - d.y), m).toBeGreaterThanOrEqual(0) }
      shapes.set(m, out)
    }
    const all = (m: string, f: (d: Dab) => boolean) => shapes.get(m)!.every(f)
    expect(all('left', (d) => d.x < 0.5)).toBe(true)
    expect(all('right', (d) => d.x > 0.5)).toBe(true)
  })
  it('las figuras buscan sitio vacío y no se amontonan', () => {
    const p = new Painting(1.4, RULES, seeded(2), EVERY); p.start()
    expect([p.move('wave'), p.move('pump')]).toEqual([true, false])
    for (let t = 0; t < 2; t += 0.05) p.update(0.05)
    expect(p.move('wave')).toBe(false) // repetir descansa más que variar
    for (let t = 0; t < 3; t += 0.05) p.update(0.05)
    const one = p.covered
    expect(p.move('wave')).toBe(true)
    for (let t = 0; t < 1.3; t += 0.05) p.update(0.05)
    expect(p.covered).toBeGreaterThan(one * 1.6)
  })
  describe('remolinos', () => {
    const spin = (brush: Brush, at: (s: number) => Partial<Body>, seconds = 5) => {
      const { p, sim } = dance(() => ({}), { seconds: 0 })
      const out: Dab[] = []
      p.on('dab', (d) => { if (d.brush === brush) out.push(d) })
      for (let t = 0; t < seconds; t += 0.05) { sim.run(49.9, () => at(t)); p.update(0.05) }
      return { out, xs: out.map((d) => d.x), ys: out.map((d) => d.y), p }
    }
    const turnsBack = (v: number[]) => { let n = 0; for (let i = 2; i < v.length; i++) if ((v[i] - v[i - 1]) * (v[i - 1] - v[i - 2]) < 0) n++; return n }
    it('cadera, vaivén corto: baja desde la cadera dando vueltas', () => {
      const { out, xs, ys } = spin('hip', (s) => ({ sway: 0.04 * Math.sin(s * 6) }), 3)
      expect(Math.abs(ys[0] - 0.735)).toBeLessThan(0.1)
      expect(ys.at(-1)! - ys[0]).toBeGreaterThan(0.08)
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.5)
      expect(turnsBack(xs)).toBeGreaterThanOrEqual(4)
      expect(out.every((d) => d.front)).toBe(true)
    })
    it('cadera, vaivén amplio: sale hacia los dos lados, a su altura', () => {
      const { xs, ys } = spin('hip', (s) => ({ sway: 0.09 * Math.sin(s * 4) }), 12)
      expect(Math.min(...xs)).toBeLessThan(0.12)
      expect(Math.max(...xs)).toBeGreaterThan(0.88)
      expect(Math.min(...ys)).toBeGreaterThan(0.4)
    })
    it('cabeza: tornado hacia arriba que se abre', () => {
      const { ys, out } = spin('head', (s) => ({ nod: 0.05 * Math.sin(s * 5) }), 6)
      expect(ys[0] - Math.min(...ys)).toBeGreaterThan(0.2)
      const wide = (d: Dab[]) => Math.max(...d.map((e) => e.x)) - Math.min(...d.map((e) => e.x))
      expect(wide(out.slice(-20))).toBeGreaterThan(wide(out.slice(0, 20)) * 1.2)
    })
    it('andar o dar un paso no es menear la cadera ni la cabeza', () => {
      const { sim } = dance((s) => ({ x: 0.5 + 0.1 * Math.sin(s * 2) }), { seconds: 8 })
      expect(sim.throws.filter((t) => t.brush === 'hip' || t.brush === 'head')).toEqual([])
    })
    it('el siguiente busca otro sitio en vez de repintar el mismo', () => {
      const { p } = spin('hip', (s) => ({ sway: 0.04 * Math.sin(s * 6) }), 5)
      const one = p.covered
      expect(spin('hip', (s) => ({ sway: 0.04 * Math.sin(s * 6) }), 10).p.covered).toBeGreaterThan(one * 1.5)
    })
  })
  it('lo pintado cuando la música ya había parado no convierte los restos en un cuadro', () => {
    const run = (late: number) => {
      const p = new Painting(); let keep = false
      p.on('finished', (e) => { keep = e.keep }); p.start(); scribble(p, 0.5); p.turn()
      for (let t = 0; t < 9; t += 0.1) { scribble(p, Math.min(0.4, t / 15)); p.update(0.1) }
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
