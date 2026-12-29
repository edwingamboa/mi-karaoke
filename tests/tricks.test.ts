import { describe, expect, it } from 'vitest'
import { P, type TrickKind } from '../src/bailar/body/types'
import { EFFECTS } from '../src/bailar/visuals/effects'
import { BADGES } from '../src/bailar/rules/badges'
import { Painting, type Dab } from '../src/bailar/rules/painting'
import { medal, trickArt, TRICKS } from '../src/bailar/tricks/catalog'
import { bump, explore, jump, seeded, Sim, type Body } from './helpers'

const watch = (fps = 20, base: Partial<Body> = {}) => {
  const s = new Sim(fps).calibrate(base)
  const kinds: TrickKind[] = []
  const power: number[] = []
  s.bus.on('trick', (t) => { kinds.push(t.kind); power.push(t.power) })
  return { s, kinds, power, base }
}
const OPEN = { armL: 0.25, armR: 0.25 }
const CROSS = { armL: -0.16, armR: -0.16, bend: 0.2 }
/** Manos juntas delante del pecho. */
const TOGETHER = { armL: -0.2, armR: -0.2, bend: 0.6 }

describe('reconocer los trucos', () => {
  it.each([[30], [20], [15]])('cada uno, a %i imágenes por segundo', (fps) => {
    for (const base of [{}, { h: 0.42 }]) {
      const at = (b: Partial<Body>) => () => ({ ...base, ...b })
      const jumped = watch(fps, base); jumped.s.run(400, jump(0.14, base)).run(500, at({}))
      expect(jumped.kinds).toEqual(['splash'])
      const rose = watch(fps, base); rose.s.run(700, at({ squat: 0.22 })).run(600, at({}))
      expect(rose.kinds).toEqual(['burst'])
      const opened = watch(fps, base); opened.s.run(500, at(OPEN)).run(500, at(CROSS)).run(500, at(OPEN))
      expect(opened.kinds).toEqual(['wings']) // y al juntarse las manos para cruzarse no cuenta como palmada
      const clapped = watch(fps, base); clapped.s.run(400, at(OPEN)).run(450, at(TOGETHER)).run(300, at(OPEN))
      expect(clapped.kinds).toEqual(['clap'])
      const posed = watch(fps, base); posed.s.run(400, at({})).run(5000, at({ armL: 0.4, armR: 0.2 }))
      expect(posed.kinds).toEqual(['statue']) // una sola vez aunque siga quieta
    }
  })
  it('más alto o más tiempo agachada, más fuerza', () => {
    const p = (f: (w: ReturnType<typeof watch>) => void) => { const w = watch(30); f(w); return w.power[0] }
    expect(p((w) => w.s.run(450, jump(0.2)).run(400, () => ({})))).toBeGreaterThan(p((w) => w.s.run(350, jump(0.09)).run(400, () => ({}))) + 0.2)
    expect(p((w) => w.s.run(1700, () => ({ squat: 0.22 })).run(500, () => ({})))).toBeGreaterThan(p((w) => w.s.run(400, () => ({ squat: 0.22 })).run(500, () => ({}))) + 0.3)
  })
  it('descansar de pie, andar, mover un brazo o dar una vuelta no son trucos', () => {
    const w = watch()
    w.s.run(6000, () => ({})).run(5000, (k) => ({ x: 0.5 + 0.12 * Math.sin(k * 12) })).run(4000, (k) => ({ armL: 0.05 + 0.4 * bump((k * 5) % 1) }))
      .run(1500, (k) => ({ turn: k, armL: 0.1, armR: 0.1 })).run(1200, () => ({}))
    expect(w.kinds).toEqual([])
  })
  it('bailar sin parar no los dispara por error', () => {
    const w = watch()
    for (let t = 0; t < 60; t += 0.05) w.s.run(49.9, () => explore(t))
    expect(w.kinds.filter((k) => k !== 'burst')).toEqual([]) // agacharse sí lo hace de verdad
  })
  it('el aro de carga crece y se apaga al salir el truco o al irse', () => {
    const w = watch(); const seen: number[] = []
    w.s.bus.on('charge', (v) => seen.push(v.power))
    w.s.run(1400, () => ({ squat: 0.22 }))
    expect(seen.at(-1)).toBeGreaterThan(0.9)
    w.s.run(600, () => ({}))
    expect(seen.at(-1)).toBe(0)
    w.s.run(1500, () => ({ squat: 0.22 })).run(2000, () => null)
    expect(seen.at(-1)).toBe(0)
  })
})

describe('ganar insignias', () => {
  const setup = () => {
    const p = new Painting(1.4, undefined, seeded(4)); const won: string[] = []; const kept: unknown[] = []
    p.on('badge', ({ id }) => won.push(id)); p.on('completed', (e) => kept.push(e.badges)); p.start()
    return { p, won, kept }
  }
  const part = (p: Painting) => (['handL', 'footL', 'hip'] as const).find((b) => p.active(b))!
  /** Llena el cuadro lo bastante para que la vuelta lo cambie. */
  const fill = (p: Painting) => { for (let i = 0; i < 300 && p.covered < 0.3; i++) { const [x, up] = [-0.9 + 1.8 * ((i * 0.7549) % 1), -0.9 + 1.8 * ((i * 0.5698) % 1)]; p.throw({ brush: part(p), x, up, from: { x: x - 0.1, up } }) } }
  it('en cada cuadro se ganan todas, una vez cada una, sin tocar el dibujo', () => {
    const { p, won } = setup(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d))
    for (const id of BADGES) expect([p.win(id), p.win(id)]).toEqual([true, false])
    for (let t = 0; t < 3; t += 0.05) p.update(0.05)
    expect([won, dabs, p.covered]).toEqual([BADGES, [], 0])
  })
  it('cada cuadro se lleva las suyas, y el siguiente empieza sin ninguna, sea cual sea el reto', () => {
    const { p, kept } = setup(); const got: string[][] = []
    p.on('finished', (e) => got.push([...e.badges]))
    for (let i = 0; i < BADGES.length; i++) { for (const id of BADGES.slice(i)) expect(p.win(id)).toBe(true); fill(p); expect(p.turn()).toBe(true) }
    expect(kept).toEqual(BADGES.map((_, i) => BADGES.slice(i)))
    p.trick({ kind: 'clap', power: 1, x: 0 }); p.finish()
    expect(got).toEqual([['clap']])
  })
  it('todas tienen dibujo y medalla', () => { for (const id of BADGES) expect(medal(id)).toContain('Insignia') })
  it('todos tienen su dibujo animado bien formado', () => {
    for (const t of TRICKS) {
      expect(t.show.length).toBe(t.frames.length)
      const svg = trickArt(t)
      expect(svg).not.toContain('NaN')
      expect((svg.match(/<g/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length)
    }
    expect(new Set(TRICKS.map((t) => t.id)).size).toBe(TRICKS.length)
  })
})

describe('efectos de las insignias', () => {
  it('todas tienen el suyo, dentro o cerca del cuadro, en cualquier forma de pantalla', () => {
    const shape = Object.fromEntries(Object.values(P).map((i, n) => [i, { x: ((n % 5) - 2) / 8, up: (n % 7) / 6 }]))
    for (const id of BADGES) for (const aspect of [0.6, 1.2, 2.4]) for (const x of [0.1, 0.5, 0.9]) {
      const points = EFFECTS[id]({ power: 1, shape }, x, { aspect, rnd: seeded(5) }).flatMap((l) => l.points)
      expect(points.length).toBeGreaterThan(10)
      for (const p of points) { expect(Number.isFinite(p.x + p.y)).toBe(true) }
      expect(points.filter((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1).length / points.length).toBeGreaterThan(0.55)
    }
  })
})
