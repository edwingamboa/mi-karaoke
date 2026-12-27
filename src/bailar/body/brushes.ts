import type { DetectionConfig } from './config'
import { P, type Baseline, type Brush, type PoseFrame, type Throw } from './types'

/** Puntos de cada pincel. En espejo, la izquierda de la persona es la izquierda de la pantalla. */
const POINTS: Record<Brush, readonly number[]> = {
  handL: [P.wristL], handR: [P.wristR], footL: [P.ankleL], footR: [P.ankleR], head: [P.nose], hip: [P.hipL, P.hipR],
}
const BRUSHES = Object.keys(POINTS) as Brush[]

/**
 * Convierte movimiento en lanzamientos de luz: uno cada vez que una parte del cuerpo se aleja
 * lo bastante de donde lanzó la última vez. El temblor del detector no llega a esa distancia,
 * así que estar quieta no pinta.
 */
export class BrushTracker {
  private from: Partial<Record<Brush, { x: number; up: number; quietUntil?: number }>> = {}
  private center: number
  private lastT = 0

  constructor(base: Baseline, private cfg: DetectionConfig['brushes']) { this.center = base.hipX }

  /** Al perder a la persona: al volver no se pinta el salto de un sitio a otro. */
  reset(): void { this.from = {} }

  update(f: PoseFrame, base: Baseline): Throw[] {
    const pts = f.points
    const dt = Math.min(Math.max(0, f.t - this.lastT), 400)
    this.lastT = f.t
    if (!pts) { this.reset(); return [] }
    // Si se queda en otro sitio, el centro la sigue muy despacio; un paso a un lado sí cuenta como lado.
    const hipX = ((pts[P.hipL].x + pts[P.hipR].x) / 2) * f.aspect
    this.center += (hipX - this.center) * (1 - Math.exp(-dt / this.cfg.centerTauMs))

    const out: Throw[] = []
    for (const brush of BRUSHES) {
      const ids = POINTS[brush]
      if (ids.some((i) => pts[i].v < this.cfg.minVisibility)) { delete this.from[brush]; continue }
      const avg = (k: 'x' | 'y') => ids.reduce((n, i) => n + pts[i][k], 0) / ids.length
      const x = (this.center - avg('x') * f.aspect) / base.height
      const up = (base.ankleY - avg('y')) / base.height
      const a = this.from[brush]
      if (!a) { this.from[brush] = { x, up }; continue }
      if (a.quietUntil && f.t < a.quietUntil) { a.x = x; a.up = up; continue }
      const d = Math.hypot(x - a.x, up - a.up)
      if (d > this.cfg.maxJump) { this.from[brush] = { x, up, quietUntil: f.t + this.cfg.jumpQuietMs }; continue }
      if (d < this.cfg.step[brush]) {
        const k = 1 - Math.exp(-dt / this.cfg.forgetMs)
        a.x += (x - a.x) * k
        a.up += (up - a.up) * k
        continue
      }
      // La luz sale lanzada: cae un poco más allá, en la dirección del gesto.
      const push = this.cfg.overshoot / d
      out.push({ brush, x: x + (x - a.x) * push, up: up + (up - a.up) * push })
      this.from[brush] = { x, up }
    }
    return out
  }
}
