import type { Brush } from '../body/types'
import type { Dab } from '../rules/painting'
import { paintPattern, shade, type Outfit } from './outfit'
import { Sponge, stampPrint, type Print, type Walk } from './sponges'
import { pickStrokes, type StrokeId } from './strokes'

/** Huella de esponja o trozo de efecto a medio aparecer. */
interface Growing { dab: Dab; print: Print | null; wait: number; t: number; steps: number }

/** Cada trozo aparece poco a poco, en estos pasos: luz suave, sin destellos. */
const STEPS = 6
const GROW_MS = 260
const DARK = '#07070f'
/** Las huellas son muchas y pequeñas: con menos pasos basta. */
const PRINT_STEPS = 3

/**
 * El cuadro. Es un lienzo 2D detrás del de Phaser: la pintura se queda sola (no hay que
 * repintarla en cada fotograma) y el collage final es una simple copia.
 */
export class Painter {
  readonly canvas = document.createElement('canvas')
  /** Capa de delante: remolinos y trucos, que las esponjas no tapan. */
  readonly front = document.createElement('canvas')
  private layers = { back: this.canvas.getContext('2d')!, front: this.front.getContext('2d')! }
  private sponges = new Map<Brush, Sponge>()
  /** Pasada en marcha de cada parte. */
  private walks = new Map<Brush, { walk: Walk; at: Dab }>()
  /** Tela de cada parte para los efectos, fija respecto al cuadro: los trazos seguidos casan sin costuras. */
  private cloth = new Map<Brush, { fill: CanvasPattern; color: string; glow: string; edge: string; light: string }>()
  private growing: Growing[] = []
  private styles: Record<Brush, StrokeId> = pickStrokes('curve')

  resize(width: number, height: number): void {
    for (const c of [this.canvas, this.front]) { c.width = width; c.height = height }
    this.wipe()
  }

  setOutfit(outfit: Outfit, styles = this.styles): void {
    this.flush()
    this.styles = styles
    this.walks.clear()
    for (const [brush, style] of Object.entries(outfit) as [Brush, Outfit[Brush]][]) {
      const c = document.createElement('canvas')
      c.width = c.height = Math.max(this.canvas.width, this.canvas.height, 1)
      paintPattern(c.getContext('2d')!, c.width, style, c.width / 38)
      this.cloth.set(brush, { fill: this.layers.back.createPattern(c, 'no-repeat')!, color: style.color, glow: `${style.color}30`, edge: shade(style.color, -0.5), light: shade(style.color, 0.85) })
      this.sponges.set(brush, new Sponge(styles[brush], style.color))
    }
  }

  add(dab: Dab, waitMs = 0): void {
    if (dab.look !== 'sponge') { this.growing.push({ dab, print: null, wait: waitMs, t: 0, steps: 0 }); return }
    const { width: w, height: h } = this.canvas
    const from = dab.trail.at(-1)!
    let now = this.walks.get(dab.brush)
    // Sigue la pasada que acababa justo ahí, o empieza otra.
    if (!now || now.at.x !== from.x || now.at.y !== from.y) this.walks.set(dab.brush, now = { walk: this.sponges.get(dab.brush)!.walk({ x: from.x * w, y: from.y * h }), at: dab })
    now.at = dab
    for (const print of now.walk.to({ x: dab.x * w, y: dab.y * h }, dab.radius * Math.sqrt(w * h), dab.dry)) this.growing.push({ dab, print, wait: waitMs, t: 0, steps: 0 })
  }

  step(dtMs: number): void {
    this.growing = this.growing.filter((m) => {
      if ((m.wait -= dtMs) > 0) return true
      m.t += dtMs
      const steps = m.print ? PRINT_STEPS : STEPS
      const until = Math.min(steps, Math.ceil((m.t / GROW_MS) * steps))
      while (m.steps < until) this.stamp(m)
      return m.steps < steps
    })
  }

  /** Termina ya lo que estuviera apareciendo. */
  flush(): void {
    for (const m of this.growing) while (m.steps < (m.print ? PRINT_STEPS : STEPS)) this.stamp(m)
    this.growing = []
  }

  /** Gota redonda, con su brillo. */
  private drop(g: CanvasRenderingContext2D, d: Dab, alpha: number): void {
    const { width: w, height: h } = this.canvas
    const { fill, edge, light } = this.cloth.get(d.brush)!
    const r = d.radius * Math.sqrt(w * h)
    const circle = (x: number, y: number, q: number, style: string | CanvasPattern, a: number) => { g.globalAlpha = a; g.fillStyle = style; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill() }
    const [x, y] = [d.x * w, d.y * h]
    circle(x, y, r * 1.18, edge, alpha)
    circle(x, y, r, fill, alpha)
    circle(x - r * 0.32, y - r * 0.34, r * 0.24, light, alpha * 0.9)
  }

  /** Tramo del cuerpo de la estatua: se funde con los de al lado, con un solo borde alrededor. */
  private solid(g: CanvasRenderingContext2D, d: Dab, alpha: number): void {
    const { width: w, height: h } = this.canvas
    const { fill, light } = this.cloth.get(d.brush)!
    const r = d.radius * Math.sqrt(w * h)
    g.lineCap = g.lineJoin = 'round'
    g.globalAlpha = alpha
    g.beginPath()
    for (const p of [...d.trail, { x: d.x + 1e-5, y: d.y }]) g.lineTo(p.x * w, p.y * h)
    g.lineWidth = r * 2
    g.strokeStyle = fill
    g.stroke()
    g.globalCompositeOperation = 'destination-over'
    g.lineWidth = r * 2 + Math.max(5, w * 0.011)
    g.strokeStyle = light
    g.stroke()
  }

  /** Cinta curva por donde pasó el gesto: brillo, borde, tela y un hilo de luz por el centro. */
  private stroke(g: CanvasRenderingContext2D, m: Growing, alpha: number): void {
    const { width: w, height: h } = this.canvas
    const { fill, glow, edge, light } = this.cloth.get(m.dab.brush)!
    const pts = [...m.dab.trail, m.dab].map((p) => ({ x: p.x * w, y: p.y * h }))
    g.beginPath()
    if (pts.length === 3) { // curva: del medio del tramo anterior al final
      const [a, b, c] = pts
      g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2)
      g.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2)
      g.lineTo(c.x, c.y)
    } else {
      g.moveTo(pts[0].x, pts[0].y)
      g.lineTo(pts.at(-1)!.x + 0.01, pts.at(-1)!.y)
    }
    const r = m.dab.radius * Math.sqrt(w * h)
    g.lineJoin = 'round'
    const line = (width: number, style: string | CanvasPattern, cap: CanvasLineCap, a: number) => {
      g.lineWidth = r * width
      g.strokeStyle = style
      g.lineCap = cap
      g.globalAlpha = a
      g.stroke()
    }
    // Borde e hilo van sin puntas redondas: así no se marcan las uniones y se lee todo el recorrido.
    line(3.1, glow, 'round', alpha)
    line(2.44, edge, 'butt', alpha)
    line(2.16, fill, 'round', alpha)
    // A tiempo con la música, más brillante.
    if (m.dab.onBeat) line(1.1, light, 'butt', alpha * 0.3)
    line(m.dab.onBeat ? 0.42 : 0.24, light, 'butt', alpha * (m.dab.onBeat ? 1.2 : 0.85))
  }

  private stamp(m: Growing): void {
    m.steps++
    const g = m.dab.front ? this.layers.front : this.layers.back
    const alpha = 0.4 * m.dab.strength
    g.save()
    if (m.print) stampPrint(g, m.print, 0.62)
    else if (m.dab.look === 'drop') this.drop(g, m.dab, alpha)
    else if (m.dab.look === 'solid') this.solid(g, m.dab, alpha)
    else this.stroke(g, m, alpha)
    g.restore()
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
    for (const layer of [this.canvas, this.front]) g.drawImage(layer, 0, 0, c.width, c.height)
    return c
  }

  /** Espacio vacío: el lienzo es transparente y lo oscuro es el fondo de la página. */
  wipe(): void {
    this.growing = []
    this.walks.clear()
    for (const g of Object.values(this.layers)) g.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
}
