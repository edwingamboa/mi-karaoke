import { Emitter } from '../src/shared/events'
import { BodyTracker } from '../src/bailar/body/tracker'
import { P, type BodyEvents, type Movement, type Point, type PoseFrame } from '../src/bailar/body/types'

export interface Body {
  /** Altura nariz–tobillos en altos de imagen: grande = cerca o alta. */
  h: number
  /** Centro horizontal y suelo, en la imagen. */
  x: number
  floor: number
  /** Todo en alturas. */
  lift: number
  squat: number
  /** −1 = brazos abajo, 1 = brazos arriba del todo. */
  arms: number
}
export const standing: Body = { h: 0.7, x: 0.5, floor: 0.92, lift: 0, squat: 0, arms: -1 }
export const ASPECT = 4 / 3

/** Persona simulada con proporciones realistas. */
export function pose(b: Partial<Body>, noise = 0, rnd: () => number = Math.random): Point[] {
  const { h, x, floor, lift, squat, arms } = { ...standing, ...b }
  const pts: Point[] = Array.from({ length: 33 }, () => ({ x, y: floor - h, v: 0.9 }))
  const put = (i: number, dx: number, up: number) => {
    const n = () => (rnd() - 0.5) * 2 * noise
    pts[i] = { x: x + (dx * h) / ASPECT + n(), y: floor - (up + lift) * h + n(), v: 0.95 }
  }
  put(P.nose, 0, 1 - squat)
  for (const [side, s, e, w, hip, k, a] of [
    [1, P.shoulderL, P.elbowL, P.wristL, P.hipL, P.kneeL, P.ankleL],
    [-1, P.shoulderR, P.elbowR, P.wristR, P.hipR, P.kneeR, P.ankleR],
  ]) {
    const sh = 0.85 - squat
    put(s, side * 0.12, sh)
    put(e, side * 0.2, sh + arms * 0.16)
    put(w, side * 0.2, sh + arms * 0.32)
    put(hip, side * 0.07, 0.55 - squat)
    put(k, side * (0.08 + squat * 0.3), 0.28 - squat / 2)
    put(a, side * 0.08, 0)
  }
  return pts
}

/** Generador con semilla: pruebas repetibles. */
export function seeded(seed = 1): () => number {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

export class Sim {
  readonly bus = new Emitter<BodyEvents>()
  readonly tracker = new BodyTracker(this.bus)
  readonly moves: Movement[] = []
  readonly presence: BodyEvents['presence'][] = []
  energy = 0
  calibrated = 0
  progress = 0
  t = 1000
  private rnd = seeded(7)

  constructor(readonly fps = 20, readonly noise = 0.002) {
    this.bus.on('movement', (m) => this.moves.push(m))
    this.bus.on('presence', (p) => this.presence.push(p))
    this.bus.on('frame', (f) => { this.energy = f.energy })
    this.bus.on('calibrated', () => { this.calibrated++ })
    this.bus.on('calibration', (c) => { this.progress = c.progress })
  }

  /** at(k) con k de 0 a 1 → postura, o null si no hay nadie. */
  run(ms: number, at: (k: number) => Partial<Body> | null): this {
    const step = 1000 / this.fps
    for (let e = 0; e < ms; e += step) {
      const b = at(e / ms)
      this.t += step
      const frame: PoseFrame = { t: this.t, aspect: ASPECT, points: b && pose(b, this.noise, this.rnd) }
      this.tracker.push(frame)
    }
    return this
  }

  calibrate(b: Partial<Body> = {}): this {
    this.tracker.startCalibration()
    return this.run(3400, () => b)
  }

  count(m: Movement): number { return this.moves.filter((x) => x === m).length }
}

/** Salto: parábola de 400 ms. */
export const jump = (height = 0.13, b: Partial<Body> = {}) => (k: number): Partial<Body> => ({ ...b, lift: 4 * height * k * (1 - k) })
/** Sube y baja suavemente entre 0 y 1. */
export const bump = (k: number) => Math.sin(Math.PI * k) ** 2
