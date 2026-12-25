import type { DetectionConfig } from './config'
import { snapshot } from './geometry'
import { P, type Baseline, type Measures, type Movement, type PoseFrame } from './types'

/** Convierte posturas en movimientos. Cada movimiento se rearma antes de contar otra vez. */
export class MovementDetector {
  baseline: Baseline
  measures: Measures | null = null
  private last: { t: number; hipY: number } | null = null
  private lastFastUp = -Infinity
  private lastJump = -Infinity
  private jumpArmed = true
  private armsArmed = true
  private squatArmed = true
  private armsSince: number | null = null
  private squatSince: number | null = null
  private anchored = true
  private uprightSince: number | null = null

  constructor(baseline: Baseline, private cfg: DetectionConfig) {
    this.baseline = { ...baseline }
  }

  /** La persona salió del encuadre: al volver hay que tomar referencia nueva. */
  lost(): void {
    this.anchored = false
    this.last = null
    this.uprightSince = this.armsSince = this.squatSince = null
  }

  update(f: PoseFrame): Movement[] {
    if (!f.points) { this.last = null; return [] }
    const { cfg, baseline: b } = this
    const pts = f.points
    const s = snapshot(pts, f.aspect)
    const dt = this.last ? f.t - this.last.t : 0
    const hipSpeed = this.last && dt > 0 ? (this.last.hipY - s.hipY) / b.height / (dt / 1000) : 0
    this.last = { t: f.t, hipY: s.hipY }

    const upright = Math.abs(s.legRatio - b.legRatio) < cfg.baseline.legRatioTolerance && Math.abs(hipSpeed) < cfg.baseline.maxHipSpeed
    if (!this.anchored) {
      this.uprightSince = upright && dt > 0 ? (this.uprightSince ?? f.t) : null
      if (this.uprightSince === null || f.t - this.uprightSince < cfg.baseline.reanchorMs) return []
      Object.assign(b, s)
      this.anchored = true
    }

    const rise = (base: number, y: number) => (base - y) / b.height
    const m: Measures = {
      hipRise: rise(b.hipY, s.hipY),
      shoulderRise: rise(b.shoulderY, s.shoulderY),
      noseRise: rise(b.noseY, s.noseY),
      ankleRise: Math.min(rise(b.ankleY, pts[P.ankleL].y), rise(b.ankleY, pts[P.ankleR].y)),
      hipSpeed,
      wristsAboveNose: rise(s.noseY, Math.max(pts[P.wristL].y, pts[P.wristR].y)),
    }
    this.measures = m
    const out: Movement[] = []

    // Saltar: sube el cuerpo entero, pies incluidos, y sube deprisa.
    if (hipSpeed >= cfg.jump.minUpSpeed) this.lastFastUp = f.t
    if (!this.jumpArmed && m.hipRise < cfg.jump.rearmRise && f.t - this.lastJump >= cfg.jump.refractoryMs) this.jumpArmed = true
    if (this.jumpArmed && m.hipRise >= cfg.jump.hipRise && m.shoulderRise >= cfg.jump.shoulderRise
      && m.ankleRise >= cfg.jump.ankleRise && f.t - this.lastFastUp <= cfg.jump.upSpeedWindowMs) {
      this.jumpArmed = false
      this.lastJump = f.t
      out.push('jump')
    }

    // Brazos arriba.
    const wristsSeen = Math.min(pts[P.wristL].v, pts[P.wristR].v) >= 0.3
    const up = wristsSeen && m.wristsAboveNose >= cfg.armsUp.aboveNose
    this.armsSince = up ? (this.armsSince ?? f.t) : null
    if (this.armsArmed && this.armsSince !== null && f.t - this.armsSince >= cfg.armsUp.holdMs) {
      this.armsArmed = false
      out.push('armsUp')
    } else if (!this.armsArmed && Math.min(pts[P.wristL].y, pts[P.wristR].y) > s.shoulderY + cfg.armsUp.rearmBelowShoulder * b.height) {
      this.armsArmed = true
    }

    // Agacharse: baja la cadera (o la cabeza) con los pies en el suelo.
    const feetStill = Math.abs(rise(b.ankleY, s.ankleY)) <= cfg.squat.maxAnkleMove
    const down = feetStill && (-m.hipRise >= cfg.squat.hipDrop || -m.noseRise >= cfg.squat.noseDrop)
    this.squatSince = down ? (this.squatSince ?? f.t) : null
    if (this.squatArmed && this.squatSince !== null && f.t - this.squatSince >= cfg.squat.holdMs) {
      this.squatArmed = false
      out.push('squat')
    } else if (!this.squatArmed && -m.hipRise < cfg.squat.rearmDrop && -m.noseRise < cfg.squat.noseDrop / 2) {
      this.squatArmed = true
    }

    // De pie y tranquila: la referencia la sigue si se acerca, se aleja o cambia de sitio.
    if (upright && dt > 0) {
      const k = 1 - Math.exp(-dt / cfg.baseline.tauMs)
      for (const key of ['height', 'hipX', 'hipY', 'shoulderY', 'noseY', 'ankleY'] as const) b[key] += (s[key] - b[key]) * k
    }
    return out
  }
}
