import type { DetectionConfig } from './config'
import { snapshot, type Snapshot } from './geometry'
import type { Baseline, PoseFrame } from './types'

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

/** Junta 3 s de la persona de pie. Si se mueve o sale, espera: nunca "falla". */
export class Calibration {
  private samples: Snapshot[] = []
  private good = 0
  private last: { t: number; s: Snapshot | null } | null = null
  constructor(private cfg: DetectionConfig['calibration']) {}

  get progress(): number { return Math.min(1, this.good / this.cfg.durationMs) }

  /** bodyOk = cuerpo entero visible en este fotograma. */
  push(f: PoseFrame, bodyOk: boolean): Baseline | null {
    const dt = this.last ? Math.min(f.t - this.last.t, 200) : 0
    const s = bodyOk && f.points ? snapshot(f.points, f.aspect) : null
    const before = this.last?.s
    this.last = { t: f.t, s }
    const still = s && before && dt > 0
      ? Math.abs(s.hipY - before.hipY) / s.height / (dt / 1000) <= this.cfg.maxHipSpeed
      : false
    if (!s || !still || s.legRatio < this.cfg.minLegRatio) {
      // Retrocede despacio en lugar de volver a cero.
      this.good = Math.max(0, this.good - dt)
      if (this.good === 0) this.samples = []
      return null
    }
    this.samples.push(s)
    this.good += dt
    if (this.good < this.cfg.durationMs) return null
    const m = (k: keyof Snapshot) => median(this.samples.map((x) => x[k]))
    return { height: m('height'), hipX: m('hipX'), hipY: m('hipY'), shoulderY: m('shoulderY'), noseY: m('noseY'), ankleY: m('ankleY'), legRatio: m('legRatio') }
  }
}
