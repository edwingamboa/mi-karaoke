import type { DetectionConfig } from './config'
import { P, type FrameHint, type Point, type PoseFrame } from './types'


/** Decide si se ve el cuerpo y, si no, cómo volver. Con histéresis para que no parpadee. */
export class Presence {
  visible = false
  hint: FrameHint | null = 'nobody'
  private since: number | null = null

  constructor(private cfg: DetectionConfig['presence']) {}

  private seen(p: Point): boolean {
    const e = this.cfg.edge
    return p.v >= this.cfg.minVisibility && p.x >= -e && p.x <= 1 + e && p.y >= -e && p.y <= 1 + e
  }

  /** strict = cuerpo entero (al calibrar). Jugando basta con un hombro, una cadera y un pie: girando, de lado, no se ven más. */
  check(f: PoseFrame, strict: boolean): FrameHint | null {
    const pts = f.points
    if (!pts) return 'nobody'
    const nose = this.seen(pts[P.nose])
    const feet = [P.ankleL, P.ankleR].filter((i) => this.seen(pts[i])).length
    const pair = (...ids: number[]) => ids[strict ? 'every' : 'some']((i) => this.seen(pts[i]))
    const core = pair(P.shoulderL, P.shoulderR) && pair(P.hipL, P.hipR)
    if (core && (strict ? nose && feet === 2 : feet >= 1)) return null
    // Se calcula con la imagen en espejo, que es lo que ve la persona.
    const x = 1 - (pts[P.shoulderL].x + pts[P.shoulderR].x + pts[P.hipL].x + pts[P.hipR].x) / 4
    if (x > 0.8) return 'moveLeft'
    if (x < 0.2) return 'moveRight'
    return 'stepBack'
  }

  /** Devuelve true si ha cambiado algo. */
  update(f: PoseFrame, strict = false): boolean {
    const now = this.check(f, strict)
    const ok = now === null
    if (ok === this.visible) {
      this.since = null
      if (!ok && now !== this.hint) { this.hint = now; return true }
      return false
    }
    this.since ??= f.t
    if (f.t - this.since < (ok ? this.cfg.backAfterMs : this.cfg.lostAfterMs)) return false
    this.visible = ok
    this.hint = now
    this.since = null
    return true
  }
}
