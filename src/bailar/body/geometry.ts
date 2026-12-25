import { P, type Point, type PoseFrame } from './types'

export interface Snapshot { hipX: number; hipY: number; shoulderY: number; noseY: number; ankleY: number; height: number; legRatio: number }

const mid = (a: number, b: number) => (a + b) / 2

export function snapshot(points: Point[], aspect: number): Snapshot {
  const hipY = mid(points[P.hipL].y, points[P.hipR].y)
  const ankleY = mid(points[P.ankleL].y, points[P.ankleR].y)
  const noseY = points[P.nose].y
  const height = Math.max(ankleY - noseY, 1e-3)
  return {
    hipX: mid(points[P.hipL].x, points[P.hipR].x) * aspect,
    hipY, ankleY, noseY, height,
    shoulderY: mid(points[P.shoulderL].y, points[P.shoulderR].y),
    legRatio: (ankleY - hipY) / height,
  }
}

/** Suavizado exponencial según el tiempo real entre fotogramas (no depende de los fps). */
export class PoseSmoother {
  private last: { t: number; points: Point[] } | null = null
  constructor(private tauMs: number) {}

  push(f: PoseFrame): PoseFrame {
    if (!f.points) return f
    // Tras un hueco largo no se arrastra la posición antigua.
    if (!this.last || f.t - this.last.t > 400) { this.last = { t: f.t, points: f.points }; return f }
    const k = 1 - Math.exp(-(f.t - this.last.t) / this.tauMs)
    const prev = this.last.points
    const points = f.points.map((p, i) => ({ x: prev[i].x + (p.x - prev[i].x) * k, y: prev[i].y + (p.y - prev[i].y) * k, v: p.v }))
    this.last = { t: f.t, points }
    return { ...f, points }
  }
}
