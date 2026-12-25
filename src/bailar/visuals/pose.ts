import { P, type Baseline, type Point } from '../body/types'

/**
 * Postura del personaje, separada de sus proporciones: el panda tiene cuerpo de dibujo,
 * así que copiamos direcciones y desplazamientos, no posiciones.
 * l/r = lado izquierdo/derecho de la PANTALLA. Distancias en alturas; y hacia abajo.
 */
export interface RigPose {
  /** Desplazamiento lateral y altura de la cadera respecto a estar de pie. */
  x: number; rise: number
  lean: number; head: number
  /** Brazos: vector hombro→codo (u) y codo→mano (f), de longitud 0–1. */
  lux: number; luy: number; lfx: number; lfy: number
  rux: number; ruy: number; rfx: number; rfy: number
  /** Pies: posición lateral respecto a la cadera y altura sobre el suelo. */
  lx: number; lup: number; rx: number; rup: number
}

export const STAND: RigPose = {
  x: 0, rise: 0, lean: 0, head: 0,
  lux: -0.45, luy: 0.85, lfx: -0.15, lfy: 0.95, rux: 0.45, ruy: 0.85, rfx: 0.15, rfy: 0.95,
  lx: -0.09, lup: 0, rx: 0.09, rup: 0,
}
const KEYS = Object.keys(STAND) as (keyof RigPose)[]

/** Mueve la postura actual hacia la meta, igual de suave a cualquier velocidad de pantalla. */
export function follow(current: RigPose, target: RigPose, dtMs: number, tauMs: number): void {
  const k = 1 - Math.exp(-dtMs / tauMs)
  for (const key of KEYS) current[key] += (target[key] - current[key]) * k
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const UPPER = 0.17
const FORE = 0.15

/** De la persona al personaje, en espejo. Lo que no se ve se queda como estaba en `prev`. */
export function fromBody(points: Point[], aspect: number, b: Baseline, prev: RigPose): RigPose {
  const h = b.height
  const X = (i: number) => (-points[i].x * aspect) / h
  const Y = (i: number) => points[i].y / h
  const ok = (...is: number[]) => is.every((i) => points[i].v >= 0.4)
  const out = { ...prev }

  const hipX = (X(P.hipL) + X(P.hipR)) / 2
  const hipY = (Y(P.hipL) + Y(P.hipR)) / 2
  const shX = (X(P.shoulderL) + X(P.shoulderR)) / 2
  const shY = (Y(P.shoulderL) + Y(P.shoulderR)) / 2
  if (ok(P.hipL, P.hipR, P.shoulderL, P.shoulderR)) {
    out.x = hipX + b.hipX / h
    out.rise = b.hipY / h - hipY
    out.lean = clamp(Math.atan2(shX - hipX, hipY - shY), -0.7, 0.7)
    out.head = clamp(Math.atan2(Y(8) - Y(7), Math.max(X(8) - X(7), 0.01)), -0.5, 0.5)
  }

  const limb = (a: number, z: number, len: number): [number, number] => {
    const dx = (X(z) - X(a)) / len
    const dy = (Y(z) - Y(a)) / len
    const m = Math.hypot(dx, dy) || 1
    const size = clamp(m, 0.45, 1) // el brazo que apunta a la cámara se acorta, pero no desaparece
    return [(dx / m) * size, (dy / m) * size]
  }
  // En espejo, la izquierda de la persona queda a la izquierda de la pantalla.
  if (ok(P.shoulderL, P.elbowL)) [out.lux, out.luy] = limb(P.shoulderL, P.elbowL, UPPER)
  if (ok(P.elbowL, P.wristL)) [out.lfx, out.lfy] = limb(P.elbowL, P.wristL, FORE)
  if (ok(P.shoulderR, P.elbowR)) [out.rux, out.ruy] = limb(P.shoulderR, P.elbowR, UPPER)
  if (ok(P.elbowR, P.wristR)) [out.rfx, out.rfy] = limb(P.elbowR, P.wristR, FORE)

  const floor = b.ankleY / h
  if (ok(P.ankleL)) { out.lx = clamp(X(P.ankleL) - hipX, -0.45, 0.1); out.lup = clamp(floor - Y(P.ankleL), 0, 0.6) }
  if (ok(P.ankleR)) { out.rx = clamp(X(P.ankleR) - hipX, -0.1, 0.45); out.rup = clamp(floor - Y(P.ankleR), 0, 0.6) }
  // Pequeñas diferencias son ruido: pies en el suelo.
  if (out.lup < 0.025) out.lup = 0
  if (out.rup < 0.025) out.rup = 0
  return out
}

const TAU = Math.PI * 2
const arms = (l: [number, number, number, number]): Partial<RigPose> => ({
  lux: -l[0], luy: l[1], lfx: -l[2], lfy: l[3], rux: l[0], ruy: l[1], rfx: l[2], rfy: l[3],
})
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** 0→1→0 con pausa arriba, para que la demostración se entienda. */
const pulse = (t: number, period: number) => clamp(0.5 - 0.75 * Math.cos((t / period) * TAU), 0, 1)

export type Clip = 'idle' | 'armsUp' | 'jump' | 'squat' | 'rest' | 'walk' | 'party'

/** Demostraciones: el personaje enseña cada movimiento sin palabras. */
export const CLIPS: Record<Clip, (t: number) => RigPose> = {
  idle: (t) => ({ ...STAND, rise: -0.012 + 0.012 * Math.sin(t * 2.4), head: 0.06 * Math.sin(t * 1.2) }),
  armsUp: (t) => {
    const k = pulse(t, 1.8)
    return { ...STAND, ...arms([0.6, mix(0.8, -0.8, k), 0.3, mix(0.95, -0.95, k)]), rise: -0.02 * (1 - k) }
  },
  jump: (t) => {
    const p = (t / 1.5) % 1
    const air = p > 0.35 && p < 0.7 ? Math.sin(((p - 0.35) / 0.35) * Math.PI) : 0
    const crouch = p <= 0.35 ? Math.sin((p / 0.35) * Math.PI) : p >= 0.7 ? Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.7 : 0
    return { ...STAND, ...arms([0.8, mix(0.6, -0.5, air), 0.6, mix(0.7, -0.8, air)]), rise: 0.22 * air - 0.13 * crouch, lup: 0.2 * air, rup: 0.2 * air }
  },
  squat: (t) => {
    const k = pulse(t, 2)
    return { ...STAND, ...arms([mix(0.45, 0.8, k), mix(0.85, 0.3, k), mix(0.15, 0.5, k), mix(0.95, -0.4, k)]), rise: -0.25 * k, lx: mix(-0.09, -0.16, k), rx: mix(0.09, 0.16, k) }
  },
  rest: (t) => {
    const s = Math.sin(t * 1.3)
    return { ...STAND, ...arms([0.85, 0.35, 0.9, 0.1]), luy: 0.35 + 0.35 * s, lfy: 0.1 + 0.4 * s, ruy: 0.35 - 0.35 * s, rfy: 0.1 - 0.4 * s, x: 0.05 * s, lean: 0.13 * s, head: 0.12 * s }
  },
  walk: (t) => {
    const s = Math.sin(t * 7)
    return { ...STAND, lup: Math.max(0, s) * 0.08, rup: Math.max(0, -s) * 0.08, lean: 0.05 * s, luy: 0.8, lfx: 0.3 * s, rfx: 0.3 * s, rise: -0.01 }
  },
  party: (t) => {
    const s = Math.sin(t * 4)
    const up = Math.abs(s)
    return { ...STAND, ...arms([0.65, -0.75, 0.2, -0.95]), lfx: -0.2 + 0.5 * s, rfx: 0.2 + 0.5 * s, x: 0.07 * Math.sin(t * 2), rise: 0.09 * up - 0.03, lup: 0.07 * up, rup: 0.07 * up, lean: 0.1 * s, head: -0.12 * s }
  },
}
