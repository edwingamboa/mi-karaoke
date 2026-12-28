import type { Brush, Movement } from '../body/types'

export interface Spot { x: number; y: number }
/** Una pincelada de la figura: k va de 0 (empieza) a 1 (acaba). Coordenadas en fracciones del cuadro. */
export interface Line { brush: Brush; steps: number; at: (k: number) => Spot }
/** Bordes de las zonas (config.ts). */
export interface Zones { left: number; right: number; middle: number; bottom: number }

const TAU = Math.PI * 2

/**
 * Cada movimiento dibuja su figura, con las partes del cuerpo que lo hacen y en sus zonas. rnd la mueve un poco
 * cada vez, para que no caigan todas en el mismo sitio.
 * Para añadir una: el movimiento en body y su dibujo aquí.
 */
export const FIGURES: Record<Movement, (rnd: () => number, z: Zones, hipLine: number) => Line[]> = {
  /** Vuelta: dos espirales opuestas que se abren, en el centro. */
  spin: (rnd, z) => {
    const start = rnd() * TAU
    const [y, tall] = [(z.middle + z.bottom) / 2, (z.bottom - z.middle) / 2]
    return [0, 1].map((i) => ({
      brush: 'hip', steps: 24,
      at: (k) => { const a = start + i * Math.PI + k * TAU * 1.4; const r = 0.12 + 0.85 * k; return { x: 0.5 + 0.44 * r * Math.cos(a), y: y + tall * r * Math.sin(a) } },
    }))
  },
  left: (rnd, z) => surf(rnd, z, -1),
  right: (rnd, z) => surf(rnd, z, 1),
  /** Olas con los brazos: dos olas que cruzan todo lo de arriba, de mano a mano pasando por la cabeza. */
  wave: (rnd, z) => {
    const y = z.middle * (0.2 + rnd() * 0.45)
    const phase = rnd() * TAU
    return [0, 1].flatMap((i) => across(z, (x) => y + i * 0.1 + 0.07 * Math.sin(x * TAU * 2.2 + phase)))
  },
  /** Brazos arriba y abajo: montañas a cada lado. */
  pump: (rnd, z) => {
    const [top, low] = [z.middle * (0.06 + rnd() * 0.2), z.middle * (0.75 + rnd() * 0.2)]
    const wide = z.left - 0.04
    return (['handL', 'handR'] as const).map((brush, i) => ({
      brush, steps: 24,
      at: (k) => { const saw = Math.abs(((k * 1.5) % 1) * 2 - 1); return { x: i ? z.right + 0.02 + wide * k : z.left - 0.02 - wide * k, y: top + (low - top) * saw } },
    }))
  },
  /** Salto: la cabeza sube como un cohete y los pies abren el agua. */
  jump: (rnd, z) => {
    const x = z.left + 0.05 + rnd() * (z.right - z.left - 0.1)
    const wide = 0.28 + rnd() * 0.15
    return [
      { brush: 'head', steps: 20, at: (k) => ({ x: x + 0.05 * Math.sin(k * TAU * 1.5), y: z.middle * (0.96 - 0.92 * k) }) },
      ...(['footL', 'footR'] as const).map((brush, i): Line => ({ brush, steps: 14, at: (k) => ({ x: 0.5 + (i ? 1 : -1) * wide * k, y: 0.98 - (1 - z.bottom) * 0.85 * Math.sin(k * Math.PI) }) })),
    ]
  },
  /** Agacharse: ondas en el agua, una con cada pie. */
  squat: (rnd, z) => {
    const tall = 1 - z.bottom
    const at = 0.2 + rnd() * 0.14
    return (['footL', 'footR'] as const).flatMap((brush, i) => [0.45, 0.95].map((size): Line => {
      const [cx, wide] = [i ? 1 - at : at, 0.19 * size]
      return { brush, steps: 14, at: (k) => ({ x: cx - wide * Math.cos(k * Math.PI), y: 0.99 - tall * size * Math.sin(k * Math.PI) }) }
    }))
  },
  /** Los dos brazos arriba: un arcoíris de lado a lado, con la cabeza en lo más alto. */
  armsUp: (rnd, z) => {
    const top = z.middle * (0.06 + rnd() * 0.25)
    return [0, 1].flatMap((i) => across(z, (x) => top + i * 0.09 + (z.middle * 0.95 - top) * (1 - Math.sqrt(Math.max(0, 1 - ((x - 0.5) / 0.5) ** 2)))))
  },
  /** Menear la cadera: un ocho acostado, a su altura. */
  hips: (rnd, z, hipLine) => {
    const wide = 0.2 + rnd() * 0.26
    const tall = 0.05 + rnd() * 0.05
    const y = hipLine - tall - rnd() * Math.max(0, hipLine - z.middle - 2 * tall)
    return [{ brush: 'hip', steps: 26, at: (k) => ({ x: 0.5 + wide * Math.sin(k * TAU), y: y + tall * Math.sin(k * TAU * 2) }) }]
  },
}

/** Una línea de lado a lado por arriba: cada tramo lo pinta la parte de esa zona. */
function across(z: Zones, y: (x: number) => number): Line[] {
  return ([['handL', 0.02, z.left], ['head', z.left, z.right], ['handR', 0.98, z.right]] as const)
    .map(([brush, from, to]) => ({ brush, steps: 14, at: (k) => { const x = from + (to - from) * k; return { x, y: y(x) } } }))
}

/** Paso, pierna o inclinación a un lado: dos olas de la cadera hacia allá, y una del pie. */
function surf(rnd: () => number, z: Zones, dir: -1 | 1): Line[] {
  const y = z.middle + 0.05 + rnd() * (z.bottom - z.middle - 0.18)
  const phase = rnd() * TAU
  const go = (k: number) => 0.5 + dir * (0.03 + 0.45 * k)
  return [
    ...[0, 1].map((i): Line => ({ brush: 'hip', steps: 16, at: (k) => ({ x: go(k), y: y + i * 0.09 + 0.035 * Math.sin(k * TAU * 1.25 + phase) }) })),
    { brush: dir < 0 ? 'footL' : 'footR', steps: 16, at: (k) => ({ x: go(k), y: (1 + z.bottom) / 2 + (1 - z.bottom) * 0.3 * Math.sin(k * TAU * 1.25 + phase) }) },
  ]
}
