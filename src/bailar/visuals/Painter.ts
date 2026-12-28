import type { Brush } from '../body/types'
import type { Dab } from '../rules/painting'
import type { Outfit } from './outfit'
import { Sponge, stampPrint, type Print, type Walk } from './sponges'
import { pickStrokes, type StrokeId } from './strokes'

/** Huella de esponja a medio aparecer. */
interface Growing { print: Print; wait: number; t: number; steps: number }

const DARK = '#07070f'
/** Cada huella aparece poco a poco, en estos pasos: luz suave, sin destellos. */
const PRINT_STEPS = 3
const PRINT_MS = 110
/** Sin puntos nuevos este tiempo, la pasada se completa. Más que lo que espera una bajada (brushes.drop), para no partirla. */
const WALK_IDLE_MS = 600

/**
 * El cuadro. Es un lienzo 2D detrás del de Phaser: la pintura se queda sola (no hay que
 * repintarla en cada fotograma) y el collage final es una simple copia.
 */
export class Painter {
  readonly canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private sponges = new Map<Brush, Sponge>()
  /** Pasada en marcha de cada parte. */
  private walks = new Map<Brush, { walk: Walk; at: Dab; idle: number }>()
  private growing: Growing[] = []
  private styles: Record<Brush, StrokeId> = pickStrokes('curve')

  resize(width: number, height: number): void {
    this.canvas.width = width
    this.canvas.height = height
    this.wipe()
  }

  setOutfit(outfit: Outfit, styles = this.styles): void {
    this.flush()
    this.styles = styles
    this.walks.clear()
    for (const [brush, style] of Object.entries(outfit) as [Brush, Outfit[Brush]][]) {
      this.sponges.set(brush, new Sponge(styles[brush], style.color))
    }
  }

  add(dab: Dab, waitMs = 0): void {
    const { width: w, height: h } = this.canvas
    const from = dab.trail.at(-1)!
    let now = this.walks.get(dab.brush)
    const go = (q: { x: number; y: number }) => ({ x: q.x * w, y: q.y * h })
    // Sigue la pasada que acababa justo ahí, o empieza otra.
    if (!now || now.at.x !== from.x || now.at.y !== from.y) this.walks.set(dab.brush, now = { walk: this.sponges.get(dab.brush)!.walk(go(from)), at: dab, idle: 0 })
    now.at = dab
    now.idle = 0
    // Curva suave: de la mitad del tramo anterior a la mitad de este, con el punto de en medio como guía. El final sale al parar.
    const r = dab.radius * Math.sqrt(w * h)
    const [b, c] = [go(from), go(dab)]
    const a = now.walk.at
    const end = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }
    const n = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(end.x - b.x, end.y - b.y)) / (r * 0.5)))
    for (let i = 1; i <= n; i++) {
      const k = i / n
      const mix = (p: number, q: number, s: number) => (1 - k) ** 2 * p + 2 * k * (1 - k) * q + k * k * s
      this.press(now.walk.to({ x: mix(a.x, b.x, end.x), y: mix(a.y, b.y, end.y) }, r, dab.dry), waitMs)
    }
  }

  private press(prints: Print[], wait: number): void { for (const print of prints) this.growing.push({ print, wait, t: 0, steps: 0 }) }

  /** Lo que faltaba hasta donde se quedó la mano. */
  private endWalks(idleMs = 0): void {
    const { width: w, height: h } = this.canvas
    for (const [brush, s] of this.walks) {
      if (s.idle < idleMs) continue
      this.press(s.walk.to({ x: s.at.x * w, y: s.at.y * h }, s.at.radius * Math.sqrt(w * h), s.at.dry), 0)
      this.walks.delete(brush)
    }
  }

  step(dtMs: number): void {
    for (const s of this.walks.values()) s.idle += dtMs
    this.endWalks(WALK_IDLE_MS)
    this.growing = this.growing.filter((m) => {
      if ((m.wait -= dtMs) > 0) return true
      m.t += dtMs
      const until = Math.min(PRINT_STEPS, Math.ceil((m.t / PRINT_MS) * PRINT_STEPS))
      while (m.steps < until) this.stamp(m)
      return m.steps < PRINT_STEPS
    })
  }

  /** Termina ya lo que estuviera apareciendo. */
  flush(): void {
    this.endWalks()
    for (const m of this.growing) while (m.steps < PRINT_STEPS) this.stamp(m)
    this.growing = []
  }

  private stamp(m: Growing): void {
    m.steps++
    this.g.save()
    stampPrint(this.g, m.print, 0.62)
    this.g.restore()
  }

  /** Copia para la galería. */
  snapshot(): HTMLCanvasElement {
    this.flush()
    const c = document.createElement('canvas')
    const k = Math.min(1, 640 / Math.max(this.canvas.width, this.canvas.height))
    c.width = Math.round(this.canvas.width * k)
    c.height = Math.round(this.canvas.height * k)
    const g = c.getContext('2d')!
    g.fillStyle = DARK
    g.fillRect(0, 0, c.width, c.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.canvas, 0, 0, c.width, c.height)
    return c
  }

  /** Espacio vacío: el lienzo es transparente y lo oscuro es el fondo de la página. */
  wipe(): void {
    this.growing = []
    this.walks.clear()
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
}
