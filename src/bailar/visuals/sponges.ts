import type { Spot } from '../rules/painting'
import { mark, shade } from './outfit'
import type { StrokeId } from './strokes'

/** Una huella de esponja, en píxeles. r = radio de la esponja; under = la aguada oscura que queda en los huecos. */
export interface Print { x: number; y: number; r: number; angle: number; image: HTMLCanvasElement; under: boolean }

/** Tamaño al que se dibujan las huellas: radio 1 = estos píxeles. */
const UNIT = 32
const SIDE = UNIT * 3.4
const VARIANTS = 4
type Rnd = () => number

/** every = distancia entre huellas, en radios. along = sigue la dirección del gesto (si no, va casi recta). */
const SHAPES: Record<StrokeId, { every: number; along: boolean; draw: (g: CanvasRenderingContext2D, rnd: Rnd) => void }> = {
  curve: { every: 0.8, along: true, draw: (g, rnd) => blob(g, 1, rnd) },
  straight: { every: 0.9, along: true, draw: (g) => { for (let i = -2; i <= 2; i++) g.fillRect(-0.62, i * 0.42 - 0.13, 1.24, 0.26) } },
  zigzag: {
    every: 1.2, along: true,
    draw: (g) => { for (const y of [-0.7, 0, 0.7]) { g.beginPath(); for (let i = -1; i <= 5; i++) g.lineTo((i - 2) * 0.3, y + (i % 2 ? 0.24 : -0.24)); g.lineWidth = 0.27; g.stroke() } },
  },
  loops: {
    every: 1.75, along: false,
    draw: (g) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 4.4; const r = 0.08 + (0.95 * i) / 40; g.lineTo(r * Math.cos(a), r * Math.sin(a)) } g.lineWidth = 0.27; g.stroke() },
  },
  stars: { every: 2.05, along: false, draw: (g) => mark(g, 'stars', 0, 0.05, 1.3) },
  hearts: { every: 1.95, along: false, draw: (g) => mark(g, 'hearts', 0, 0, 1.05) },
  bubbles: {
    every: 1.6, along: false,
    draw: (g, rnd) => { for (const [x, y, r] of [[-0.25, 0.15, 0.72], [0.72, -0.5, 0.34], [0.6, 0.75, 0.22]]) { g.beginPath(); g.arc(x, y, r * (0.85 + 0.3 * rnd()), 0, 7); g.lineWidth = 0.22; g.stroke() } },
  },
}

/** Mancha redonda de borde desigual. */
function blob(g: CanvasRenderingContext2D, r: number, rnd: Rnd): void {
  g.beginPath()
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; const q = r * (0.88 + 0.2 * rnd()); g.lineTo(q * Math.cos(a), q * Math.sin(a)) }
  g.closePath()
  g.fill()
}

/** Las huellas de la esponja de una parte del cuerpo: varias, para que no se note la repetición, y otras secas y rayadas. */
export class Sponge {
  private wet: HTMLCanvasElement[]
  private dry: HTMLCanvasElement[]
  private wash: HTMLCanvasElement[]

  constructor(readonly style: StrokeId, color: string, rnd: Rnd = Math.random) {
    const some = (draw: (g: CanvasRenderingContext2D) => void) => Array.from({ length: VARIANTS }, () => {
      const c = document.createElement('canvas')
      c.width = c.height = Math.ceil(SIDE)
      const g = c.getContext('2d')!
      g.translate(SIDE / 2, SIDE / 2)
      g.scale(UNIT, UNIT)
      draw(g)
      return c
    })
    const dots = (g: CanvasRenderingContext2D, n: number, min: number, max: number) => { for (let i = 0; i < n; i++) { g.beginPath(); g.arc((rnd() - 0.5) * 2.6, (rnd() - 0.5) * 2.6, min + (max - min) * rnd(), 0, 7); g.fill() } }
    const print = (pores: number, streaks: number) => (g: CanvasRenderingContext2D) => {
      g.fillStyle = g.strokeStyle = color
      g.lineJoin = 'round'
      SHAPES[style].draw(g, rnd)
      // Pintura más clara y más oscura a parches, y los poros de la esponja.
      g.globalCompositeOperation = 'source-atop'
      g.globalAlpha = 0.5
      g.fillStyle = shade(color, 0.3)
      dots(g, 9, 0.08, 0.3)
      g.fillStyle = shade(color, -0.25)
      dots(g, 9, 0.06, 0.22)
      g.globalCompositeOperation = 'destination-out'
      g.globalAlpha = 0.85
      dots(g, pores, 0.04, 0.15)
      for (let i = 0; i < streaks; i++) g.fillRect(-1.5 + rnd() * 0.6, (rnd() - 0.5) * 2.3, 1.2 + rnd() * 1.4, 0.05 + 0.1 * rnd())
    }
    this.wet = some(print(style === 'curve' ? 44 : 12, 0))
    this.dry = some(print(16, style === 'curve' ? 11 : 6))
    this.wash = some((g) => { g.fillStyle = shade(color, -0.62); blob(g, 1.12, rnd) })
  }

  /** Empieza a pasar la esponja. */
  walk(at: Spot): Walk { return new Walk(this, at) }

  /** n = número de huella; dry = 0–1. */
  pick(n: number, dry: number): HTMLCanvasElement { return ((n * 7) % 10) / 10 < dry ? this.dry[n % VARIANTS] : this.wet[n % VARIANTS] }
  under(n: number): HTMLCanvasElement { return this.wash[n % VARIANTS] }
}

/** Una pasada: deja huellas repartidas por igual a lo largo del camino, aunque el gesto llegue a trozos. */
export class Walk {
  private walked = 0
  private washed = 0
  private n = 0
  constructor(private sponge: Pick<Sponge, 'style' | 'pick' | 'under'>, private from: Spot) {}
  /** Por dónde va. */
  get at(): Spot { return this.from }

  to(p: Spot, r: number, dry = 0): Print[] {
    const from = this.from
    const len = Math.hypot(p.x - from.x, p.y - from.y)
    this.from = p
    if (!len) return []
    const [ux, uy] = [(p.x - from.x) / len, (p.y - from.y) / len]
    const { every, along } = SHAPES[this.sponge.style]
    const spread = (gap: number, done: number): [Spot[], number] => {
      const out: Spot[] = []
      let d = gap - done
      for (; d <= len; d += gap) out.push({ x: from.x + ux * d, y: from.y + uy * d })
      return [out, len - (d - gap)]
    }
    const [wash, washed] = spread(r * 0.6, this.washed)
    const [prints, walked] = spread(r * every, this.walked)
    this.washed = washed
    this.walked = walked
    const way = Math.atan2(uy, ux)
    return [
      ...wash.map((q, i): Print => ({ ...q, r, angle: way + i, image: this.sponge.under(i), under: true })),
      ...prints.map((q): Print => { const n = this.n++; return { ...q, r, angle: along ? way : (n % 2 ? 1 : -1) * 0.2, image: this.sponge.pick(n, dry), under: false } }),
    ]
  }
}

/** Pinta la huella; alpha se va sumando mientras aparece. */
export function stampPrint(g: CanvasRenderingContext2D, p: Print, alpha: number): void {
  const k = p.r / UNIT
  g.globalAlpha = alpha
  if (p.under) g.globalCompositeOperation = 'destination-over' // solo en los huecos: no tapa lo ya pintado
  g.translate(p.x, p.y)
  g.rotate(p.angle)
  g.drawImage(p.image, (-SIDE / 2) * k, (-SIDE / 2) * k, SIDE * k, SIDE * k)
}
