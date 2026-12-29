import type { DetectionConfig } from './config'
import { P, type Accent, type AccentPart, type Baseline, type PoseFrame } from './types'

interface Swing { way: 1 | -1 | 0; peak: number; at: number }

/** Acentos del baile: el instante en que cada vaivén (cadera, rebote, manos, pasos) cambia de sentido. */
export class AccentDetector {
  private swings: Partial<Record<AccentPart, Swing>> = {}
  constructor(private cfg: DetectionConfig['accents']) {}

  reset(): void { this.swings = {} }

  update(f: PoseFrame, b: Baseline): Accent[] {
    const pts = f.points
    if (!pts) return []
    const { size, minVisibility } = this.cfg
    const seen = (...is: number[]) => is.every((i) => pts[i].v >= minVisibility)
    const shoulders = (pts[P.shoulderL].y + pts[P.shoulderR].y) / 2
    const [l, r] = [pts[P.wristL], pts[P.wristR]]
    const hands = seen(P.wristL, P.wristR)
    const now: Record<AccentPart, number | null> = {
      hip: ((pts[P.hipL].x + pts[P.hipR].x) / 2) * f.aspect,
      bounce: shoulders,
      handL: seen(P.wristL) ? l.y - shoulders : null,
      handR: seen(P.wristR) ? r.y - shoulders : null,
      clap: hands ? Math.hypot((l.x - r.x) * f.aspect, l.y - r.y) : null,
      step: seen(P.ankleL, P.ankleR) ? pts[P.ankleL].y - pts[P.ankleR].y : null,
    }
    const out: Accent[] = []
    for (const part of Object.keys(now) as AccentPart[]) {
      if (now[part] === null) { delete this.swings[part]; continue }
      const v = now[part]! / b.height
      const s = (this.swings[part] ??= { way: 0, peak: v, at: f.t })
      if (!s.way) { if (Math.abs(v - s.peak) >= size[part]) this.swings[part] = { way: v > s.peak ? 1 : -1, peak: v, at: f.t } } else if ((v - s.peak) * s.way >= 0) { s.peak = v; s.at = f.t } else if ((s.peak - v) * s.way >= size[part]) {
        out.push({ part, way: s.way, t: s.at })
        this.swings[part] = { way: s.way === 1 ? -1 : 1, peak: v, at: f.t }
      }
    }
    return out
  }
}
