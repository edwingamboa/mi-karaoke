import type { Spot } from './figures'

const TAU = Math.PI * 2
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Camino de un remolino: `at(k)` da un punto por cada brazo, de 0 (empieza) a 1 (acaba), en `loops` vueltas. */
export interface Swirl { loops: number; at: (k: number) => Spot[] }

/** Tornado: de un punto a otro, hacia arriba o hacia abajo. r = ancho al empezar y al acabar; a = forma del cuadro. */
export function tornado(x: number, from: number, to: number, r: [number, number], pitch: number, a: number): Swirl {
  const loops = Math.abs(to - from) / pitch
  return {
    loops,
    at: (k) => { const w = mix(r[0], r[1], k); const t = k * loops * TAU; return [{ x: x + w * Math.cos(t), y: mix(from, to, k) + w * a * 0.34 * Math.sin(t) }] },
  }
}

/** Dos remolinos que salen del cuerpo, uno hacia cada lado. */
export function sideways(x: number, y: number, tall: number, pitch: number, a: number): Swirl {
  const loops = 0.45 / pitch
  return {
    loops,
    at: (k) => [0.05, 0.95].map((edge) => {
      const t = k * loops * TAU
      return { x: mix(x, edge, k) + (tall / a) * 0.75 * Math.cos(t), y: y + tall * mix(0.6, 1, k) * Math.sin(t) }
    }),
  }
}

/** Mide el vaivén: cuánto se ha movido (en vaivenes enteros, 1 = ida y vuelta) y cómo es de ancho. */
export class Sway {
  /** De un extremo al otro. */
  width = 0
  private last: number | null = null
  private dir = 0
  private edge = 0
  private far = 0

  /** Empieza otro trazo: el salto hasta aquí no cuenta. */
  lift(x: number): void { this.last = x; if (!this.dir) this.edge = this.far = x }

  /** Devuelve la parte de vuelta que añade este movimiento. */
  move(x: number): number {
    if (this.last === null) { this.lift(x); return 0 }
    const d = x - this.last
    this.last = x
    if (!this.dir) this.dir = Math.sign(d)
    if ((x - this.far) * this.dir > 0) this.far = x
    else if (Math.abs(x - this.far) > 0.08) { // cambió de sentido
      const swing = Math.abs(this.far - this.edge)
      this.width = this.width ? mix(this.width, swing, 0.5) : swing
      this.edge = this.far
      this.far = x
      this.dir = -this.dir
    }
    const now = Math.max(this.width, Math.abs(this.far - this.edge))
    return Math.abs(d) / (2 * Math.min(2, Math.max(0.35, now)))
  }
}
