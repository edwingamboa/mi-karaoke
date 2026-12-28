import { Emitter } from '../src/shared/events'
import { BodyTracker } from '../src/bailar/body/tracker'
import { P, type BodyEvents, type Movement, type Point, type PoseFrame, type Throw } from '../src/bailar/body/types'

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
  /** Un brazo distinto: ángulo en vueltas; 0 = abajo, 0,25 = en cruz, 0,5 = arriba. */
  armL?: number
  armR?: number
  /** Codos doblados: 0 = estirados, 1 = manos en los hombros. */
  bend?: number
  /** Pie que se abre hacia su lado. */
  kickL?: number
  kickR?: number
  /** Cadera hacia un lado, con hombros y pies quietos. */
  sway?: number
  /** Inclinación del tronco hacia un lado de la imagen. */
  lean?: number
  /** Solo la cabeza hacia un lado, con el cuerpo quieto. */
  nod?: number
  /** Una mano en un punto exacto: x hacia su lado, desde el centro del cuerpo, y altura sobre el suelo. */
  handL?: [number, number]
  handR?: [number, number]
  /** Vuelta sobre sí: 0–1. */
  turn?: number
  /** De espaldas el detector confunde izquierda y derecha. */
  confused?: boolean
}
export const standing: Body = { h: 0.7, x: 0.5, floor: 0.92, lift: 0, squat: 0, arms: -1 }
export const ASPECT = 4 / 3

/** Persona simulada con proporciones realistas. */
export function pose(b: Partial<Body>, noise = 0, rnd: () => number = Math.random): Point[] {
  const { h, x, floor, lift, squat, arms, armL, armR, kickL = 0, kickR = 0, sway = 0, bend = 0, lean = 0, nod = 0, turn: spin = 0 } = { ...standing, ...b }
  const pts: Point[] = Array.from({ length: 33 }, () => ({ x, y: floor - h, v: 0.9 }))
  const put = (i: number, dx: number, up: number) => {
    const n = () => (rnd() - 0.5) * 2 * noise
    const tilt = up > 0.5 ? ((up - 0.5) / 0.5) * lean : 0
    pts[i] = { x: x + ((dx * Math.cos(spin * 2 * Math.PI) + tilt) * h) / ASPECT + n(), y: floor - (up + lift) * h + n(), v: 0.95 }
  }
  put(P.nose, 0, 1 - squat)
  pts[P.nose].x += (nod * h) / ASPECT
  pts[P.nose].x += (0.07 * Math.sin(spin * 2 * Math.PI) * h) / ASPECT // de perfil, la nariz se adelanta
  for (const [side, s, e, w, hip, k, a] of [
    [1, P.shoulderL, P.elbowL, P.wristL, P.hipL, P.kneeL, P.ankleL],
    [-1, P.shoulderR, P.elbowR, P.wristR, P.hipR, P.kneeR, P.ankleR],
  ]) {
    const sh = 0.85 - squat
    put(s, side * 0.12, sh)
    const turn = side > 0 ? armL : armR
    const kick = side > 0 ? kickL : kickR
    for (const [i, len] of [[e, 0.16], [w, 0.32 * (1 - bend)]]) {
      if (turn === undefined) put(i, side * 0.2, sh + arms * len)
      else put(i, side * (0.12 + Math.sin(turn * 2 * Math.PI) * len), sh - Math.cos(turn * 2 * Math.PI) * len)
    }
    const hand = side > 0 ? b.handL : b.handR
    if (hand) { put(e, side * (0.12 + hand[0]) / 2, (sh + hand[1]) / 2 - 0.05); put(w, side * hand[0], hand[1]) }
    put(hip, sway + side * 0.07, 0.55 - squat)
    put(k, side * (0.08 + squat * 0.3), 0.28 - squat / 2)
    put(a, side * (0.08 + kick), kick * 0.35)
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
  readonly throws: Throw[] = []
  readonly presence: BodyEvents['presence'][] = []
  energy = 0
  calibrated = 0
  progress = 0
  t = 1000
  private rnd = seeded(7)
  private rndTurn = seeded(11)

  constructor(readonly fps = 20, readonly noise = 0.002) {
    this.bus.on('movement', (m) => this.moves.push(m))
    this.bus.on('throw', (t) => this.throws.push(t))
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
      if (b) {
        const a = (b.turn ?? 0) * 2 * Math.PI + (this.rndTurn() - 0.5) * 0.15
        frame.turn = b.confused && Math.cos(a) < 0 ? a + Math.PI : a
      }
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

/** Baile que explora: brazos por todas partes, pasos a los lados, patadas y sentadillas. s = segundos. */
export const explore = (s: number, b: Partial<Body> = {}): Partial<Body> => {
  const wave = (period: number, shift = 0) => 0.5 - 0.5 * Math.cos(((s / period) + shift) * 2 * Math.PI)
  const h = b.h ?? standing.h
  return {
    ...b, x: 0.5 + (0.3 * h / ASPECT) * Math.sin(s * 0.9), armL: 0.05 + 0.42 * wave(1.7), armR: 0.05 + 0.42 * wave(2.1, 0.3), bend: 0.75 * wave(5.3) ** 1.5,
    squat: Math.max(0, wave(7) - 0.6) * 0.6, kickL: 0.3 * Math.max(0, wave(3.1) - 0.5) * 2, kickR: 0.3 * Math.max(0, wave(3.1, 0.5) - 0.5) * 2,
  }
}
