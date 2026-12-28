import type { DetectionConfig } from './config'
import { snapshot, type Snapshot } from './geometry'
import { SwingDetector } from './swing'
import { sway } from './brushes'
import { LegDetector, SideDetector, SpinDetector } from './travel'
import { P, type Baseline, type Measures, type Movement, type PoseFrame } from './types'

/** Lo que se actualiza de la referencia; las proporciones de la persona no cambian. */
const KEYS = ['height', 'hipX', 'hipY', 'shoulderY', 'noseY', 'ankleY'] as const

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
  private back: { since: number; seen: Snapshot[] } | null = null

  private spin: SpinDetector
  private side: SideDetector
  private leg: LegDetector
  private lastSide: { side: Movement; t: number; leg: boolean } | null = null
  private wave: SwingDetector
  private pump: SwingDetector
  private arms: SwingDetector[]
  private hips: SwingDetector

  constructor(baseline: Baseline, private cfg: DetectionConfig) {
    this.spin = new SpinDetector(cfg.spin)
    this.side = new SideDetector(cfg.side)
    this.leg = new LegDetector(cfg.leg)
    this.wave = new SwingDetector(cfg.wave)
    this.pump = new SwingDetector(cfg.pump)
    this.arms = [0, 1].map(() => new SwingDetector({ ...cfg.wave, size: cfg.wave.size / 2.5 }))
    this.hips = new SwingDetector(cfg.hips)
    this.baseline = { ...baseline }
  }

  /** La persona salió del encuadre: al volver hay que tomar referencia nueva. */
  lost(): void {
    this.anchored = false
    this.last = this.back = null
    this.spin.reset()
    for (const d of [this.side, this.leg, this.wave, this.pump, ...this.arms, this.hips]) d.reset()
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
      const back = (this.back ??= { since: f.t, seen: [] })
      if (Math.abs(s.legRatio - b.legRatio) < cfg.baseline.legRatioTolerance) back.seen.push(s)
      this.uprightSince = upright && dt > 0 ? (this.uprightSince ?? f.t) : null
      const still = this.uprightSince !== null && f.t - this.uprightSince >= cfg.baseline.reanchorMs
      const dancing = f.t - back.since >= cfg.baseline.reanchorMaxMs && back.seen.length > 0
      if (!still && !dancing) return []
      const from = still ? [s] : back.seen
      for (const key of KEYS) b[key] = from.reduce((sum, x) => sum + x[key], 0) / from.length
      this.anchored = true
    }

    const spun = this.spin.update(f.t, f.turn)
    const turning = spun || Math.max(Math.abs(this.spin.turned), Math.abs(this.spin.facing)) > cfg.side.maxTurned
    if (turning) this.side.reset()
    const torso = (pts[P.shoulderL].x + pts[P.shoulderR].x) / 2
    const leaned = this.side.update(f.t, -(torso + (pts[P.nose].x - torso) * cfg.side.head) * f.aspect / b.height)

    const x = (a: number, z: number) => ((pts[a].x + pts[z].x) / 2) * f.aspect / b.height
    const feetSeen = Math.min(pts[P.ankleL].v, pts[P.ankleR].v) >= cfg.brushes.minVisibility
    const legSide = feetSeen && !turning ? this.leg.update(x(P.hipL, P.hipR) - x(P.ankleL, P.ankleR)) : null
    // Inclinarse y abrir la pierna hacia el mismo lado es un solo gesto; y si no coinciden, manda la pierna.
    const recent = this.lastSide && f.t - this.lastSide.t < cfg.side.sameSideMs ? this.lastSide : null
    const side = legSide ? (recent?.side === legSide && !recent.leg ? null : legSide) : leaned && (!recent || recent.side !== leaned) && !this.leg.out ? leaned : null
    if (side) this.lastSide = { side, t: f.t, leg: !!legSide }

    const rise = (base: number, y: number) => (base - y) / b.height
    const m: Measures = {
      hipRise: rise(b.hipY, s.hipY),
      shoulderRise: rise(b.shoulderY, s.shoulderY),
      noseRise: rise(b.noseY, s.noseY),
      ankleRise: Math.min(rise(b.ankleY, pts[P.ankleL].y), rise(b.ankleY, pts[P.ankleR].y)),
      hipSpeed,
      wristsAboveNose: rise(s.noseY, Math.max(pts[P.wristL].y, pts[P.wristR].y)),
      turned: this.spin.turned,
      sideways: this.side.moved,
    }
    this.measures = m
    const out: Movement[] = []
    if (spun) out.push('spin')
    if (side) out.push(side)
    if (Math.min(pts[P.wristL].v, pts[P.wristR].v) >= 0.3) {
      const [l, r] = [P.wristL, P.wristR].map((i) => rise(s.shoulderY, pts[i].y))
      this.arms[0].update(f.t, l)
      this.arms[1].update(f.t, r)
      const both = this.arms.every((a) => a.active(f.t)) // con un solo brazo no hay figura: ya pinta su trazo
      if (this.wave.update(f.t, l - r) && both) out.push('wave')
      if (this.pump.update(f.t, (l + r) / 2) && both) out.push('pump')
    }
    if (this.leg.out) this.hips.reset() // una patada al lado no es un meneo
    else if (this.hips.update(f.t, sway((...ids) => ({ x: ids.reduce((n, i) => n + pts[i].x, 0) / ids.length * f.aspect / b.height, up: 0 }), () => feetSeen).x)) out.push('hips')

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
      for (const key of KEYS) b[key] += (s[key] - b[key]) * k
    }
    return out
  }
}
