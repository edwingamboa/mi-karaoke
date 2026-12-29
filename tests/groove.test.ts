import { describe, expect, it } from 'vitest'
import { Groove } from '../src/bailar/rules/groove'
import { explore, seeded, Sim, type Body } from './helpers'

/** Baila `seconds` con música a `bpm`; devuelve a los cuántos segundos gana la insignia, o Infinity. */
function dance(at: (s: number) => Partial<Body>, { bpm = 120, seconds = 20, delay = 0, fps = 20 } = {}): number {
  const s = new Sim(fps, 0.003).calibrate()
  const g = new Groove()
  const from = s.t
  let won = Infinity
  s.bus.on('accent', (a) => {
    const period = 60 / bpm
    const beats = ((a.t - from) / 1000 + delay) / period
    if (g.add(a, { phase: beats - Math.round(beats), period })) won = Math.min(won, (s.t - from) / 1000)
  })
  s.run(seconds * 1000, (k) => at(k * seconds))
  return won
}
const cycle = (s: number, bpm: number, beats: number) => Math.sin((s * bpm / 60 / beats) * 2 * Math.PI)
/** Una persona no es un reloj: cada vaivén se adelanta o se atrasa un poco, y no acumula. */
const human = (seed: number, ms: number) => { const r = seeded(seed); const off = Array.from({ length: 200 }, () => (r() + r() + r() - 1.5) * 2 * ms / 1000); return (s: number) => { const i = Math.floor(s / 0.5); const k = s / 0.5 - i; return s + off[i] * (1 - k) + off[i + 1] * k } }
const MOVES: Record<string, (v: number) => Partial<Body>> = {
  cadera: (v) => ({ sway: 0.05 * v }),
  rebote: (v) => ({ squat: 0.04 + 0.04 * v }),
  brazos: (v) => ({ armL: 0.25 + 0.1 * v, armR: 0.25 - 0.1 * v }),
  palmas: (v) => ({ armL: 0.03 + 0.2 * v, armR: 0.03 + 0.2 * v, bend: 0.3 }),
}

describe('insignia de ritmo', () => {
  it.each(Object.keys(MOVES).flatMap((m) => [1, 2].flatMap((b) => [88, 120].map((bpm) => [m, b, bpm] as const))))('%s, un vaivén cada %i golpes a %i: la gana en unos segundos', (m, beats, bpm) => {
    for (const fps of [15, 25]) for (const delay of [0, 0.13, 0.27]) {
      const h = human(3, 35)
      const t = dance((s) => MOVES[m](cycle(h(s), bpm, beats)), { bpm, delay, fps })
      expect(t).toBeGreaterThan(4.5); expect(t).toBeLessThan(18)
    }
  })
  it.each([[97, 120], [104, 120], [140, 120], [120, 100], [75, 100]])('bailando a %i con música a %i no la gana', (mine, bpm) => {
    for (const m of Object.keys(MOVES)) expect(dance((s) => MOVES[m](cycle(s, mine, 1)), { bpm, seconds: 40 })).toBe(Infinity)
  })
  it('explorar sin escuchar la música casi nunca la da', () => {
    const runs = [84, 91, 100, 108, 117, 126, 133, 142].map((bpm) => dance(explore, { bpm, seconds: 60 }))
    expect(runs.filter((r) => r < Infinity).length).toBeLessThanOrEqual(2)
  })
  it('quieta no hay ritmo', () => expect(dance(() => ({}))).toBe(Infinity))
  it('una pausa larga o un cuadro nuevo empiezan la cuenta otra vez', () => {
    const g = new Groove(); const beat = { phase: 0.1, period: 0.5 }
    const hits = (from: number, n: number) => Array.from({ length: n }, (_, i) => g.add({ part: 'hip', way: i % 2 ? 1 : -1, t: from + i * 500 }, beat))
    expect(hits(0, 11)).not.toContain(true)
    expect(hits(9000, 11)).not.toContain(true)
    g.reset(); expect(hits(14500, 11)).not.toContain(true)
    expect(hits(20000, 12).at(-1)).toBe(true)
  })
})
