import type { DetectionConfig } from './config'
import { P, type PoseFrame } from './types'

const WEIGHTS: [number, number][] = [
  [P.wristL, 1], [P.wristR, 1], [P.elbowL, 0.6], [P.elbowR, 0.6],
  [P.kneeL, 0.8], [P.kneeR, 0.8], [P.ankleL, 0.8], [P.ankleR, 0.8],
  [P.hipL, 0.7], [P.hipR, 0.7], [P.nose, 0.7],
]

/** Energía 0–100: cuánto se mueve el cuerpo, medido en alturas por segundo. */
export class EnergyMeter {
  value = 0
  private last: PoseFrame | null = null
  constructor(private cfg: DetectionConfig['energy']) {}

  update(f: PoseFrame, height: number): number {
    const prev = this.last
    this.last = f
    if (!prev || f.t <= prev.t) return this.value
    const dt = f.t - prev.t
    let target = 0
    if (f.points && prev.points && dt < 400) {
      let sum = 0
      let total = 0
      for (const [i, w] of WEIGHTS) {
        const a = prev.points[i]
        const b = f.points[i]
        if (a.v < 0.5 || b.v < 0.5) continue // un brazo tapado no resta
        const speed = Math.hypot((b.x - a.x) * f.aspect, b.y - a.y) / height / (dt / 1000)
        sum += Math.min(speed, this.cfg.maxPointSpeed) * w
        total += w
      }
      const mean = total ? sum / total : 0
      target = Math.max(0, Math.min(1, (mean - this.cfg.noiseSpeed) / (this.cfg.fullSpeed - this.cfg.noiseSpeed))) * 100
    }
    const tau = target > this.value ? this.cfg.attackMs : this.cfg.releaseMs
    this.value += (target - this.value) * (1 - Math.exp(-dt / tau))
    return this.value
  }
}
