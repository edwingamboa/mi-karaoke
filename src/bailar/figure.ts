import type { Brush } from './body/types'

/**
 * El personaje como figura: proporciones, postura y dónde queda cada articulación. Es lo único que comparten `body`
 * (que pinta con ellas) y `visuals` (que las dibuja): así la esponja está siempre en la mano, no cerca.
 */

/** Postura. l/r = lado izquierdo/derecho de la PANTALLA. Distancias en alturas; y hacia abajo. */
export interface RigPose {
  /** Desplazamiento lateral y altura de la cadera respecto a estar de pie. */
  x: number; rise: number
  /** Lo que sube todo el cuerpo, pies incluidos: empinarse o saltar. */
  fly: number
  lean: number; head: number
  /** Brazos: vector hombro→codo (u) y codo→mano (f), de longitud 0–1. */
  lux: number; luy: number; lfx: number; lfy: number
  rux: number; ruy: number; rfx: number; rfy: number
  /** Pies: posición lateral respecto a la cadera y altura sobre el suelo. */
  lx: number; lup: number; rx: number; rup: number
}

export const STAND: RigPose = {
  x: 0, rise: 0, fly: 0, lean: 0, head: 0,
  lux: -0.45, luy: 0.85, lfx: -0.15, lfy: 0.95, rux: 0.45, ruy: 0.85, rfx: 0.15, rfy: 0.95,
  lx: -0.09, lup: 0, rx: 0.09, rup: 0,
}
export const POSE_KEYS = Object.keys(STAND) as (keyof RigPose)[]

/* Proporciones, en fracciones de su altura. Los brazos y las piernas miden siempre lo mismo: nunca se estiran. */
const LEG = 0.325
const BONE = 0.156
const HIP = { half: 0.062, up: 0.01 }
export const SHOULDER = { half: 0.088, up: 0.175 }
export const UPPER = 0.17
export const FORE = 0.165
const CROWN = 0.255

/** Altura de la mano con el brazo levantado. */
export const RAISED = LEG + SHOULDER.up + UPPER + FORE

/** Tamaño y sitio del personaje, en fracciones del cuadro. */
export const HERO = { floor: 0.94, height: 0.66, width: 0.68 }
/** Su altura, en altos de cuadro. aspect = ancho / alto. */
export const tall = (aspect: number): number => Math.min(HERO.height, HERO.width * aspect)

export interface V { x: number; y: number }
export interface Limb { from: V; joint: V; end: V }
export interface Joints {
  hip: V; neck: V; crown: V
  /** Giro de la cabeza y cuánto se encoge el tronco. */
  turn: number; stretch: number
  arms: { l: Limb; r: Limb }; legs: { l: Limb; r: Limb }
  /** Donde va cada esponja. */
  spots: Record<Brush, V>
}

/** Dos huesos de largo fijo. side = hacia dónde dobla, −1…1 (suave, para que el codo no salte). */
function twoBones(a: V, want: V, l1: number, l2: number, side: number): Limb {
  const d = Math.hypot(want.x - a.x, want.y - a.y) || 1e-6
  const reach = Math.min(d, l1 + l2 - 1e-4)
  const dir = { x: (want.x - a.x) / d, y: (want.y - a.y) / d }
  const end = { x: a.x + dir.x * reach, y: a.y + dir.y * reach }
  const along = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + reach * reach) / (2 * Math.max(reach, 0.02))))
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side
  return { from: a, end, joint: { x: a.x + dir.x * along - dir.y * out, y: a.y + dir.y * along + dir.x * out } }
}

/** Articulaciones de una postura. Origen: el suelo, entre los pies; en alturas del personaje; y hacia abajo. */
export function joints(p: RigPose): Joints {
  // Al saltar sube todo; al agacharse solo baja la cadera, los pies se quedan.
  const hip: V = { x: p.x, y: -(p.rise >= 0 ? LEG + p.rise * 1.1 : Math.max(0.13, LEG + p.rise * 0.75)) - p.fly }
  const [cos, sin] = [Math.cos(p.lean), Math.sin(p.lean)]
  /** Punto relativo a la cadera, girado con el tronco: hombros y caderas van pegados a él. */
  const body = (x: number, up: number): V => ({ x: hip.x + x * cos + up * sin, y: hip.y + x * sin - up * cos })
  // El tronco se encoge un poco al agacharse y se estira al saltar.
  const stretch = Math.max(0.9, Math.min(1.07, 1 + p.rise * 0.45))

  const leg = (side: number, fx: number, up: number): Limb => {
    const want = { x: hip.x + fx * 0.95, y: -(0.045 + up * 1.1) - p.fly }
    const a = body(side * HIP.half, HIP.up)
    return twoBones(a, want, BONE, BONE, -side)
  }
  const arm = (side: number, ux: number, uy: number, fx: number, fy: number): Limb => {
    const s = body(side * SHOULDER.half, SHOULDER.up * stretch)
    const to = { x: ux * UPPER + fx * FORE, y: uy * UPPER + fy * FORE }
    const d = Math.hypot(to.x, to.y) || 1e-6
    // El codo va hacia donde lo tiene la persona; si no se nota, hacia fuera.
    const off = (to.x * uy - to.y * ux) * UPPER / d
    return twoBones(s, { x: s.x + to.x, y: s.y + to.y }, UPPER, FORE, Math.max(-1, Math.min(1, off / 0.03 - side * 0.3)))
  }
  const legs = { l: leg(-1, p.lx, p.lup), r: leg(1, p.rx, p.rup) }
  const arms = { l: arm(-1, p.lux, p.luy, p.lfx, p.lfy), r: arm(1, p.rux, p.ruy, p.rfx, p.rfy) }
  const at = body(0, (SHOULDER.up + 0.025) * stretch)
  const neck = { x: at.x, y: at.y - 0.02 }
  const turn = p.lean * 0.6 + p.head
  const crown = { x: neck.x + Math.sin(turn) * CROWN, y: neck.y - Math.cos(turn) * CROWN }
  return { hip, neck, crown, turn, stretch, arms, legs, spots: { handL: arms.l.end, handR: arms.r.end, footL: legs.l.end, footR: legs.r.end, head: crown, hip } }
}

/** Del personaje al cuadro: 0,0 = el centro; ±1 = los bordes; up hacia arriba. */
export function onCanvas(v: V, aspect: number): { x: number; up: number } {
  const u = tall(aspect)
  return { x: (v.x * u * 2) / aspect, up: 1 - 2 * (HERO.floor + v.y * u) }
}
