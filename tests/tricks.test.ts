import { describe, expect, it } from 'vitest'
import type { TrickKind } from '../src/bailar/body/types'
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
    p.on('badge', (id) => won.push(id)); p.on('completed', (e) => kept.push(e.badge)); p.start()
    return { p, won, kept }
  }
  const part = (p: Painting) => (['handL', 'footL', 'hip'] as const).find((b) => p.active(b))!
  /** Llena el cuadro lo bastante para que la vuelta lo cambie. */
  const fill = (p: Painting) => { for (let i = 0; i < 300 && p.covered < 0.3; i++) { const [x, up] = [-0.9 + 1.8 * ((i * 0.7549) % 1), -0.9 + 1.8 * ((i * 0.5698) % 1)]; p.throw({ brush: part(p), x, up, from: { x: x - 0.1, up } }) } }
  it('solo cuenta la de este cuadro, una vez, y no toca el dibujo', () => {
    const { p, won } = setup(); const dabs: Dab[] = []; p.on('dab', (d) => dabs.push(d))
    for (const kind of BADGES) if (kind !== p.goal) expect(p.trick({ kind, power: 1, x: 0 })).toBe(false)
    expect(p.trick({ kind: p.goal!, power: 1, x: 0 })).toBe(true)
    expect(p.trick({ kind: p.goal!, power: 1, x: 0 })).toBe(false)
    for (let t = 0; t < 3; t += 0.05) p.update(0.05)
    expect([won, dabs, p.covered]).toEqual([[p.goal], [], 0])
  })
  it('se queda con su cuadro, y el siguiente ofrece otra que falte', () => {
    const { p, won, kept } = setup()
    for (let i = 0; i < 9; i++) { p.trick({ kind: p.goal!, power: 1, x: 0 }); fill(p); expect(p.turn()).toBe(true) }
    expect(new Set(won)).toEqual(new Set(BADGES)) // casan con su reto, pero en dos rondas salen todas
    expect(kept).toEqual(won)
    fill(p); p.turn()
    expect(kept.at(-1)).toBeNull() // sin ganarla, el cuadro va sin insignia
  })
  it('un cuadro con insignia se guarda al final aunque esté a medias', () => {
    const { p } = setup(); const end: unknown[] = []
    p.on('finished', (e) => end.push(e)); fill(p); p.turn()
    const goal = p.goal!
    p.throw({ brush: part(p), x: 0, up: 0, from: { x: 0.1, up: 0 } }); p.trick({ kind: goal, power: 1, x: 0 }); p.finish()
    expect(end).toEqual([{ keep: true, badge: goal }])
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
