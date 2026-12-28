import { describe, expect, it } from 'vitest'
import type { TrickKind } from '../src/bailar/body/types'
import { DECK } from '../src/bailar/rules/deck'
import { Painting, type Dab } from '../src/bailar/rules/painting'
import { Announcer } from '../src/bailar/tricks/announcer'
import { trickArt, TRICKS, type TrickId } from '../src/bailar/tricks/catalog'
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

describe('efectos', () => {
  const shape = (() => { let s: Record<number, { x: number; up: number }> | undefined; const w = watch(); w.s.bus.on('trick', (t) => { s = t.shape }); w.s.run(3500, () => ({ armL: 0.4, armR: 0.2 })); return s })()
  it.each(['splash', 'burst', 'wings', 'clap', 'statue'] as const)('%s: sale poco a poco, dentro del cuadro, delante, y descansa', (kind) => {
    for (const aspect of [1.4, 0.72]) {
      const p = new Painting(aspect, undefined, seeded(4), () => DECK.flat()); const dabs: Dab[] = []; const said: string[] = []
      p.on('dab', (d) => dabs.push(d)); p.on('effect', (e) => said.push(e)); p.start()
      expect(p.trick({ kind, power: 1, x: 0.3, shape })).toBe(true)
      expect(p.trick({ kind, power: 1, x: 0.3, shape })).toBe(false)
      p.update(0.1)
      const early = dabs.length
      for (let t = 0; t < 1.5; t += 0.05) p.update(0.05)
      expect(dabs.length).toBeGreaterThan(early)
      for (const d of dabs) { expect(d.front).toBe(true); expect(Math.min(d.x, d.y, 1 - d.x, 1 - d.y)).toBeGreaterThan(0) }
      expect(p.covered).toBeGreaterThan(0.02)
      expect(p.covered).toBeLessThan(0.45)
      expect(said).toEqual([kind])
    }
  })
  it('la mariposa es igual a los dos lados', () => {
    const p = new Painting(1.4, undefined, seeded(4), () => DECK.flat()); const dabs: Dab[] = []
    p.on('dab', (d) => dabs.push(d)); p.start(); p.trick({ kind: 'wings', power: 1, x: 0 })
    for (let t = 0; t < 1.5; t += 0.05) p.update(0.05)
    for (const d of dabs) expect(dabs.some((e) => e.brush === d.brush && Math.abs(e.x + d.x - 1) < 0.002 && Math.abs(e.y - d.y) < 0.002)).toBe(true)
  })
})

describe('anunciar los trucos', () => {
  it('la primera vez dura más y se dice; después, solo la tarjeta y sin repetirla seguida', () => {
    const learned: TrickId[][] = []
    const a = new Announcer(new Set(), (all) => learned.push(all))
    expect(a.happened('clap', 0)).toEqual({ id: 'clap', first: true, ms: 3600 })
    expect(a.happened('wings', 1000)).toBeNull() // no tapa la primera
    expect(a.happened('clap', 5000)).toBeNull()
    expect(a.happened('wings', 5000)?.first).toBe(true)
    expect(a.happened('clap', 12000)).toEqual({ id: 'clap', first: false, ms: 1700 })
    expect(learned).toEqual([['clap'], ['clap', 'wings']])
  })
  it('si la voz está hablando se ve la tarjeta, y el nombre se dice la próxima vez', () => {
    const a = new Announcer(new Set())
    expect(a.happened('clap', 0, false)?.first).toBe(false)
    expect(a.happened('clap', 20000)?.first).toBe(true)
  })
  it('las ideas empiezan por lo que aún no le ha salido', () => {
    const a = new Announcer(new Set<TrickId>(['clap']))
    expect(a.idea(['clap', 'wings'], 0)).toBe('wings')
    expect(new Announcer(new Set<TrickId>(['clap', 'wings'])).idea(['clap', 'wings'], 2)).toBe('clap')
  })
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
