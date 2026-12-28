import type { DetectionConfig } from './config'
import { P, type Baseline, type Measures, type Movement, type Point, type PoseFrame, type Trick, type TrickKind } from './types'

type Found = Omit<Trick, 'x'>
const clamp = (v: number) => Math.max(0, Math.min(1, v))
/** Partes que tienen que estarse quietas para la estatua. */
const STILL = [P.nose, P.wristL, P.wristR, P.hipL, P.hipR, P.ankleL, P.ankleR]
const BODY = Object.values(P)

/**
 * Trucos: movimientos de dos tiempos (caer, subir, abrir, juntar, quedarse quieta) que hacen un efecto especial.
 * Solo dice cuál y con cuánta fuerza; qué se pinta lo deciden las reglas.
 */
export class TrickDetector {
  /** 0–1: lo cargado que está el que se prepara (agachada, o quieta como estatua). */
  charge = 0
  charging: TrickKind = 'burst'
  private air: { since: number; peak: number } | null = null
  private low: number | null = null
  private apartAt = -Infinity
  private meet: number | null = null
  private crossSince: number | null = null
  private crossedAt = -Infinity
  private still: { since: number; at: Point[] } | null = null
  private stamped: Point[] | null = null

  constructor(private cfg: DetectionConfig) {}

  /** La persona se fue o está girando: nada de lo empezado vale. */
  reset(): void {
    this.air = this.still = null
    this.low = this.meet = this.crossSince = null
    this.apartAt = this.crossedAt = -Infinity
    this.charge = 0
  }

  update(f: PoseFrame, m: Measures, b: Baseline, moves: readonly Movement[]): Found[] {
    const pts = f.points
    if (!pts) return []
    const out: Found[] = []
    this.jump(f.t, m, moves, out)
    const loading = this.squat(f.t, m, moves, out)
    this.hands(f, pts, b, out)
    const posing = this.statue(f, pts, b, out)
    this.charge = Math.max(loading, posing)
    if (this.charge) this.charging = loading ? 'burst' : 'statue'
    return out
  }

  /** Salpica al caer: más alto, más fuerte. */
  private jump(t: number, m: Measures, moves: readonly Movement[], out: Found[]): void {
    const { jump, tricks } = this.cfg
    if (moves.includes('jump')) this.air = { since: t, peak: 0 }
    if (!this.air) return
    this.air.peak = Math.max(this.air.peak, m.hipRise)
    if (m.hipRise < jump.rearmRise) {
      out.push({ kind: 'splash', power: clamp((this.air.peak - jump.hipRise) / (tricks.highJump - jump.hipRise)) })
      this.air = null
    } else if (t - this.air.since > tricks.maxAirMs) this.air = null
  }

  /** Agachada se carga; al subir, estalla. */
  private squat(t: number, m: Measures, moves: readonly Movement[], out: Found[]): number {
    const { squat, tricks } = this.cfg
    if (moves.includes('squat')) this.low = t
    if (this.low === null) return 0
    const held = t - this.low
    if (held > tricks.maxChargeMs) { this.low = null; return 0 } // se sentó
    const power = clamp(held / tricks.chargeMs)
    if (-m.hipRise < squat.rearmDrop && -m.noseRise < squat.noseDrop / 2) { this.low = null; out.push({ kind: 'burst', power }); return 0 }
    return 0.15 + 0.85 * power
  }

  /** Palmada, y brazos que se cruzan y se abren. Cruzarlos también junta las manos: por eso la palmada espera un momento. */
  private hands(f: PoseFrame, pts: Point[], b: Baseline, out: Found[]): void {
    const { clap, wings } = this.cfg.tricks
    const [l, r] = [pts[P.wristL], pts[P.wristR]]
    const wide = (p: Point, q: Point) => ((p.x - q.x) * f.aspect) / b.height
    const front = wide(pts[P.shoulderL], pts[P.shoulderR]) > wings.minShoulders // de lado o de espaldas, izquierda y derecha se confunden
    if (!front || Math.min(l.v, r.v) < clap.minVisibility) { this.meet = this.crossSince = null; return }
    const high = ((pts[P.hipL].y + pts[P.hipR].y) / 2 - (l.y + r.y) / 2) / b.height > clap.aboveHip
    const dx = wide(l, r) // negativo = cruzadas
    const apart = Math.hypot(dx, (l.y - r.y) / b.height)

    if (apart > clap.open) this.apartAt = f.t
    if (this.meet === null && high && apart < clap.near && f.t - this.apartAt < clap.withinMs) { this.meet = f.t; this.apartAt = -Infinity }

    if (high && dx < -wings.over) {
      this.meet = null
      this.crossSince ??= f.t
      if (f.t - this.crossSince >= wings.holdMs) this.crossedAt = f.t
    } else this.crossSince = null

    if (this.meet !== null && f.t - this.meet >= clap.waitMs) { this.meet = null; out.push({ kind: 'clap', power: 0.5 }) }
    if (dx > wings.spread && f.t - this.crossedAt < wings.openMs) { this.crossedAt = -Infinity; out.push({ kind: 'wings', power: 0.5 }) }
  }

  /** Una pose sin moverse. De pie con los brazos caídos no cuenta: eso es descansar. */
  private statue(f: PoseFrame, pts: Point[], b: Baseline, out: Found[]): number {
    const { statue } = this.cfg.tricks
    const far = (p: Point[], q: Point[]) => Math.max(...STILL.map((i) => Math.hypot((p[i].x - q[i].x) * f.aspect, p[i].y - q[i].y))) / b.height
    if (this.stamped && far(this.stamped, pts) > statue.newPose) this.stamped = null
    if (!this.still || far(this.still.at, pts) > statue.tolerance) { this.still = { since: f.t, at: pts }; return 0 }
    const hipY = (pts[P.hipL].y + pts[P.hipR].y) / 2
    const hand = (hipY - Math.min(pts[P.wristL].y, pts[P.wristR].y)) / b.height
    const feet = (Math.abs(pts[P.ankleL].x - pts[P.ankleR].x) * f.aspect) / b.height
    const seen = STILL.every((i) => pts[i].v >= statue.minVisibility)
    if (this.stamped || this.low !== null || !seen || (hand < statue.hand && feet < statue.feet)) return 0
    const held = f.t - this.still.since
    if (held < statue.holdMs) return clamp((held - statue.showMs) / (statue.holdMs - statue.showMs))
    this.stamped = pts
    const floor = Math.max(pts[P.ankleL].y, pts[P.ankleR].y)
    const hipX = (pts[P.hipL].x + pts[P.hipR].x) / 2
    const shape = Object.fromEntries(BODY.map((i) => [i, { x: ((hipX - pts[i].x) * f.aspect) / b.height, up: (floor - pts[i].y) / b.height }]))
    out.push({ kind: 'statue', power: 0.5, shape })
    return 0
  }
}
