import type { Brush } from '../body/types'
import type { Spot } from '../rules/figures'
import { shuffle } from './outfit'

export const STROKES = ['curve', 'straight', 'zigzag', 'loops', 'stars', 'hearts', 'bubbles'] as const
export type StrokeId = (typeof STROKES)[number]
/** random = cada parte con el suyo, y cambian en cada cuadro. */
export type StrokeChoice = StrokeId | 'random'
export const STROKE_CHOICES: StrokeChoice[] = ['random', ...STROKES]
export type Shape = 'stars' | 'hearts' | 'bubbles'

export const STROKE_NAMES: Record<StrokeChoice, string> = {
  random: 'Trazos sorpresa', curve: 'Curvas', straight: 'Rectas', zigzag: 'Zigzag', loops: 'Rizos', stars: 'Estrellas', hearts: 'Corazones', bubbles: 'Burbujas',
}

const BRUSHES: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']
/** El trazo de cada parte en un cuadro. */
export function pickStrokes(choice: StrokeChoice, rnd: () => number = Math.random): Record<Brush, StrokeId> {
  const list = shuffle(STROKES, rnd)
  return Object.fromEntries(BRUSHES.map((b, i) => [b, choice === 'random' ? list[i] : choice])) as Record<Brush, StrokeId>
}

/** Lo que hay que dibujar, en píxeles. width = parte del grosor normal; under = cinta oscura bajo las figuritas. */
export type Piece =
  | { kind: 'line'; pts: Spot[]; r: number; under?: boolean }
  | { kind: 'shape'; shape: Shape; x: number; y: number; r: number; angle: number }

/** Medidas en grosores del trazo (r). Todo cabe más o menos en lo que las reglas dan por pintado. */
const STRAIGHT = { length: 7 }
const ZIGZAG = { step: 2.3, tall: 1.5, thick: 0.75 }
const LOOPS = { size: 1.7, every: 3.4, thick: 0.55, dots: 12 }
const SHAPES = { every: 2.9, size: 1.6 }

/** Lleva un trazo con su estilo: recibe por dónde pasa el gesto y dice qué dibujar. */
export class Pen {
  private anchor: Spot
  private walked = 0
  private side = 1
  private n = 0

  constructor(readonly style: StrokeId, private at: Spot) { this.anchor = at }

  to(p: Spot, r: number): Piece[] {
    const from = this.at
    const len = Math.hypot(p.x - from.x, p.y - from.y)
    this.at = p
    if (!len) return []
    if (this.style === 'straight') {
      if (Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) < r * STRAIGHT.length) return []
      return this.line(p, r)
    }
    const [ux, uy] = [(p.x - from.x) / len, (p.y - from.y) / len]
    /** Puntos repartidos por igual a lo largo del camino, aunque lleguen a trozos. */
    const every = (gap: number): Spot[] => {
      const out: Spot[] = []
      let d = gap - this.walked
      for (; d <= len; d += gap) out.push({ x: from.x + ux * d, y: from.y + uy * d })
      this.walked = len - (d - gap)
      return out
    }
    if (this.style === 'zigzag') {
      return every(r * ZIGZAG.step).flatMap((q) => {
        this.side = -this.side
        const tall = this.side * r * ZIGZAG.tall
        return this.line({ x: q.x - uy * tall, y: q.y + ux * tall }, r * ZIGZAG.thick)
      })
    }
    if (this.style === 'loops') {
      const pts = every((r * LOOPS.every) / LOOPS.dots).map((q) => {
        const a = (++this.n / LOOPS.dots) * Math.PI * 2
        return { x: q.x + Math.sin(a) * r * LOOPS.size, y: q.y + (Math.cos(a) - 1) * r * LOOPS.size * 0.8 }
      })
      if (!pts.length) return []
      const all = [this.anchor, ...pts]
      this.anchor = pts.at(-1)!
      return [{ kind: 'line', pts: all, r: r * LOOPS.thick }]
    }
    const shape = this.style as Shape
    return [
      { kind: 'line', pts: [from, p], r, under: true },
      ...every(r * SHAPES.every).map((q): Piece => {
        const i = this.n++
        return { kind: 'shape', shape, x: q.x, y: q.y, r: r * SHAPES.size * (shape === 'bubbles' ? [1, 0.6, 0.8][i % 3] : 1), angle: (i % 2 ? 1 : -1) * 0.22 }
      }),
    ]
  }

  /** Se levantó el pincel: lo que quedaba por dibujar. */
  end(r: number): Piece[] {
    const left = Math.hypot(this.at.x - this.anchor.x, this.at.y - this.anchor.y)
    return (this.style === 'straight' || this.style === 'zigzag') && left > r ? this.line(this.at, this.style === 'zigzag' ? r * ZIGZAG.thick : r) : []
  }

  private line(to: Spot, r: number): Piece[] {
    const from = this.anchor
    this.anchor = to
    return [{ kind: 'line', pts: [from, to], r }]
  }
}

/** Dibujitos para los botones, en un cuadro de 48. */
export function strokeIcon(id: StrokeId): string {
  const line = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
  const three = (d: string) => [[13, 34, 0.8], [35, 32, 0.8], [24, 14, 0.95]].map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="${d}" fill="currentColor"/>`).join('')
  const art: Record<StrokeId, string> = {
    curve: line('M6 30C12 8 20 8 24 24S36 40 42 18'),
    straight: line('M7 38L20 12 28 34 41 9'),
    zigzag: line('M5 30l6-13 7 14 6-14 7 14 6-14 6 13'),
    loops: line('M5 32C16 34 20 12 13 12S9 32 21 32 31 12 24 12 20 32 32 32 42 12 35 12 31 32 43 32'),
    stars: three('M0-11L3-4 11-3.500 5 2 7 10 0 6-7 10-5 2-11-3.500-3-4Z'),
    hearts: three('M0 10C-18-2-7-14 0-5 7-14 18-2 0 10Z'),
    bubbles: '<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="17" cy="30" r="10"/><circle cx="34" cy="17" r="7"/><circle cx="36" cy="36" r="4"/></g>',
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${art[id]}</svg>`
}
