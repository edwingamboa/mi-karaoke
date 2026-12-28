import type { Brush, Movement } from '../body/types'

export interface Spot { x: number; y: number }
/** Una pincelada de la figura: k va de 0 (empieza) a 1 (acaba). Coordenadas en fracciones del cuadro. */
export interface Line { brush: Brush; steps: number; at: (k: number) => Spot }

const TAU = Math.PI * 2

/**
 * Cada movimiento dibuja su figura. rnd la mueve un poco cada vez, para que no caigan todas en el mismo sitio.
 * Para añadir una: el movimiento en body y su dibujo aquí.
 */
export const FIGURES: Record<Movement, (rnd: () => number, hipLine: number) => Line[]> = {
  /** Vuelta: dos espirales opuestas que se abren. */
  spin: (rnd) => {
    const start = rnd() * TAU
    return (['handL', 'handR'] as const).map((brush, i) => ({
      brush, steps: 20,
      at: (k) => { const a = start + i * Math.PI + k * TAU * 1.15; const r = 0.08 + 0.38 * k; return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) } },
    }))
  },
  left: (rnd) => surf(rnd, -1),
  right: (rnd) => surf(rnd, 1),
  /** Olas con los brazos: dos olas que cruzan todo el cuadro. */
  wave: (rnd) => {
    const y = 0.2 + rnd() * 0.5
    const phase = rnd() * TAU
    return (['handL', 'handR'] as const).map((brush, i) => ({
      brush, steps: 24,
      at: (k) => ({ x: i ? 0.96 - 0.92 * k : 0.04 + 0.92 * k, y: y + i * 0.11 + 0.09 * Math.sin((i ? 1 - k : k) * TAU * 2 + phase) }),
    }))
  },
  /** Brazos arriba y abajo: montañas que se abren hacia los dos lados. */
  pump: (rnd) => {
    const [top, bottom] = [0.12 + rnd() * 0.2, 0.62 + rnd() * 0.25]
    return (['handL', 'handR'] as const).map((brush, i) => ({
      brush, steps: 24,
      at: (k) => { const saw = Math.abs(((k * 1.5) % 1) * 2 - 1); return { x: 0.5 + (i ? 1 : -1) * (0.05 + 0.4 * k), y: top + (bottom - top) * saw } },
    }))
  },
  /** Salto: una fuente que sube y se abre. */
  jump: (rnd) => {
    const wide = 0.26 + rnd() * 0.18
    const high = 0.66 + rnd() * 0.18
    const jet = (dir: number) => (k: number) => ({ x: 0.5 + dir * wide * k, y: 0.92 - high * Math.sin(k * Math.PI * 0.78) })
    return [{ brush: 'footL', steps: 16, at: jet(-1) }, { brush: 'footR', steps: 16, at: jet(1) }, { brush: 'head', steps: 12, at: (k) => ({ x: 0.5 + 0.03 * Math.sin(k * TAU), y: 0.92 - (high + 0.06) * k }) }]
  },
  /** Agacharse: ondas en el agua, desde abajo. */
  squat: (rnd) => {
    const x = 0.35 + rnd() * 0.3
    const k0 = 0.8 + rnd() * 0.4
    return (['hip', 'footL', 'footR'] as const).map((brush, i) => ({
      brush, steps: 16,
      at: (k) => { const r = (0.13 + 0.12 * i) * k0; return { x: x - r * Math.cos(k * Math.PI), y: 0.97 - r * 1.05 * Math.sin(k * Math.PI) } },
    }))
  },
  /** Los dos brazos arriba: un arcoíris. */
  armsUp: (rnd) => {
    const base = 0.6 + rnd() * 0.3
    const size = 0.8 + rnd() * 0.2
    return (['handL', 'handR'] as const).map((brush, i) => ({
      brush, steps: 20,
      at: (k) => { const r = (0.45 - 0.1 * i) * size; const a = (i ? 1 - k : k) * Math.PI; return { x: 0.5 - r * Math.cos(a), y: base - r * 1.15 * Math.sin(a) } },
    }))
  },
  /** Menear la cadera: un ocho acostado, a su altura. */
  hips: (rnd, hipLine) => {
    const wide = 0.2 + rnd() * 0.22
    const tall = 0.07 + rnd() * 0.07
    return [{ brush: 'hip', steps: 26, at: (k) => ({ x: 0.5 + wide * Math.sin(k * TAU), y: hipLine + tall * Math.sin(k * TAU * 2) }) }]
  },
}

/** Paso o inclinación a un lado: dos olas hacia allá. */
function surf(rnd: () => number, dir: -1 | 1): Line[] {
  const y = 0.18 + rnd() * 0.42
  const phase = rnd() * TAU
  return ([`hand${dir < 0 ? 'L' : 'R'}`, `foot${dir < 0 ? 'L' : 'R'}`] as const).map((brush, i) => ({
    brush, steps: 14,
    at: (k) => ({ x: 0.5 + dir * (0.04 + 0.44 * k), y: y + i * 0.22 + 0.06 * Math.sin(k * TAU * 1.25 + phase) }),
  }))
}
