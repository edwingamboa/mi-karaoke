import type { Accent } from '../body/types'
import { RULES } from './config'

/** Dónde del compás cayó un momento: phase en golpes (−0,5…0,5) y segundos entre golpes. */
export interface BeatPoint { phase: number; period: number }

/**
 * ¿Baila al ritmo? No pide clavar el golpe: la cámara y el parlante tienen retrasos que no se conocen. Mira si los
 * vaivenes de una parte caen una y otra vez en el mismo punto del compás; a otro ritmo, o sin él, se reparten.
 */
export class Groove {
  private runs = new Map<string, { t: number; phase: number }[]>()
  constructor(private cfg = RULES.groove) {}

  reset(): void { this.runs.clear() }

  /** Un acento del baile. Devuelve si con él ya lleva un buen rato al ritmo. */
  add(a: Accent, beat: BeatPoint | null): boolean {
    if (!beat) return false
    // Un vaivén por golpe acentúa siempre el mismo lado; uno cada dos golpes, los dos.
    return [`${a.part}`, `${a.part}${a.way}`].map((key) => {
      const run = this.runs.get(key) ?? []
      if (run.length && a.t - run.at(-1)!.t > this.cfg.maxGap * beat.period * 1000) run.length = 0
      run.push({ t: a.t, phase: beat.phase })
      if (run.length > this.cfg.accents) run.shift()
      this.runs.set(key, run)
      return run.length === this.cfg.accents && a.t - run[0].t >= this.cfg.minSeconds * 1000 && together(run.map((x) => x.phase)) >= this.cfg.together
    }).some(Boolean)
  }
}

/** 1 = todos en el mismo punto del compás; 0 = repartidos. */
const together = (phases: number[]) => {
  const sum = (f: (v: number) => number) => phases.reduce((s, p) => s + f(p * 2 * Math.PI), 0)
  return Math.hypot(sum(Math.cos), sum(Math.sin)) / phases.length
}
