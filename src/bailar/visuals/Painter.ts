import type { Brush } from '../body/types'
import type { Dab } from '../rules/painting'
import { mark, paintPattern, shade, type Outfit } from './outfit'
import { Pen, pickStrokes, type Piece, type StrokeId } from './strokes'

/** Mancha o trozo de trazo a medio aparecer. */
interface Growing { dab: Dab; stamp: HTMLCanvasElement | null; piece: Piece | null; angle: number; behind: boolean; wait: number; t: number; steps: number }
/** Trazo en marcha. Una parte puede llevar varios a la vez: el del gesto y los de una figura. */
interface Stroke { pen: Pen; dab: Dab; r: number; wait: number; idle: number }

const STAMP = 280
const VARIANTS = 3
/** Parte del sello que es mancha; el resto es el brillo que deja alrededor. */
const CORE = 0.74
/** Cada mancha aparece poco a poco, en estos pasos: luz suave, sin destellos. */
const STEPS = 6
const GROW_MS = 260
const DARK = '#07070f'
/** Sin puntos nuevos este tiempo, el trazo se da por acabado. */
const STROKE_IDLE_MS = 450

/**
 * El cuadro. Es un lienzo 2D detrás del de Phaser: la pintura se queda sola (no hay que
 * repintarla en cada fotograma) y el collage final es una simple copia.
 */
export class Painter {
  readonly canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  /** Tela de cada pincel, fija respecto al cuadro: los trazos seguidos casan sin costuras. */
  private cloth = new Map<Brush, { fill: CanvasPattern; color: string; under: string; glow: string; edge: string; light: string }>()
  private stamps = new Map<Brush, HTMLCanvasElement[]>()
  private growing: Growing[] = []
  private styles: Record<Brush, StrokeId> = pickStrokes('curve')
  private strokes: Stroke[] = []

  resize(width: number, height: number): void {
    this.canvas.width = width
    this.canvas.height = height
    this.wipe()
  }

  setOutfit(outfit: Outfit, styles = this.styles): void {
    this.flush()
    this.styles = styles
    for (const [brush, style] of Object.entries(outfit) as [Brush, Outfit[Brush]][]) {
      const c = document.createElement('canvas')
      c.width = c.height = Math.max(this.canvas.width, this.canvas.height, 1)
      paintPattern(c.getContext('2d')!, c.width, style, c.width / 38)
      this.cloth.set(brush, { fill: this.g.createPattern(c, 'no-repeat')!, color: style.color, under: shade(style.color, -0.68), glow: `${style.color}30`, edge: shade(style.color, -0.5), light: shade(style.color, 0.85) })
      this.stamps.set(brush, Array.from({ length: VARIANTS }, () => makeStamp(style)))
    }
  }

  /** behind = solo se ve en los huecos: no tapa lo que ya está pintado. */
  add(dab: Dab, waitMs = 0, behind = false): void {
    const from = dab.trail?.at(-1)
    if (from && this.styles[dab.brush] !== 'curve') { this.follow(dab, from, waitMs); return }
    const variants = this.stamps.get(dab.brush)!
    this.growing.push({ dab, piece: null, stamp: dab.trail ? null : variants[Math.floor(Math.random() * VARIANTS)], angle: Math.random() * 7, behind, wait: waitMs, t: 0, steps: 0 })
  }

  /** Sigue el trazo que acababa justo ahí, o empieza otro. */
  private follow(dab: Dab, from: { x: number; y: number }, wait: number): void {
    const { width: w, height: h } = this.canvas
    let s = this.strokes.find((o) => o.dab.brush === dab.brush && o.dab.x === from.x && o.dab.y === from.y)
    if (!s) this.strokes.push(s = { pen: new Pen(this.styles[dab.brush], { x: from.x * w, y: from.y * h }), dab, r: 0, wait, idle: 0 })
    Object.assign(s, { dab, wait, idle: 0, r: dab.radius * Math.sqrt(w * h) })
    this.grow(s, s.pen.to({ x: dab.x * w, y: dab.y * h }, s.r))
  }

  private grow({ dab, wait }: Stroke, pieces: Piece[]): void {
    for (const piece of pieces) this.growing.push({ dab, piece, stamp: null, angle: 0, behind: false, wait, t: 0, steps: 0 })
  }

  private endStrokes(idleMs = 0): void {
    this.strokes = this.strokes.filter((s) => {
      if (s.idle < idleMs) return true
      this.grow({ ...s, wait: 0 }, s.pen.end(s.r))
      return false
    })
  }

  step(dtMs: number): void {
    for (const s of this.strokes) s.idle += dtMs
    this.endStrokes(STROKE_IDLE_MS)
    this.growing = this.growing.filter((m) => {
      if ((m.wait -= dtMs) > 0) return true
      m.t += dtMs
      const until = Math.min(STEPS, Math.ceil((m.t / GROW_MS) * STEPS))
      while (m.steps < until) this.stamp(m)
      return m.steps < STEPS
    })
  }

  /** Termina ya lo que estuviera apareciendo. */
  flush(): void {
    this.endStrokes()
    for (const m of this.growing) while (m.steps < STEPS) this.stamp(m)
    this.growing = []
  }

  /** Trozo de un trazo con estilo: línea quebrada, rizo o figurita. */
  private piece(m: Growing, p: Piece, alpha: number): void {
    const g = this.g
    const { fill, color, under, glow, edge, light } = this.cloth.get(m.dab.brush)!
    g.lineJoin = g.lineCap = 'round'
    g.globalAlpha = alpha
    if (p.kind === 'shape') {
      g.translate(p.x, p.y)
      g.rotate(p.angle)
      g.lineWidth = p.r * 0.34
      g.strokeStyle = edge
      const shape = p.shape === 'bubbles' ? 'dots' : p.shape
      mark(g, shape, 0, 0, p.r * (shape === 'dots' ? 1.25 : 1))
      g.stroke()
      g.fillStyle = color
      g.fill()
      g.fillStyle = light
      g.globalAlpha = alpha * (m.dab.onBeat ? 1 : 0.7)
      if (shape === 'dots') { g.beginPath(); g.arc(-p.r * 0.3, -p.r * 0.32, p.r * 0.22, 0, 7); g.fill() } else mark(g, shape, 0, 0, p.r * 0.42)
      return
    }
    g.beginPath()
    for (const q of p.pts) g.lineTo(q.x, q.y)
    const line = (width: number, style: string | CanvasPattern, cap: CanvasLineCap = 'round') => { g.lineCap = cap; g.lineWidth = p.r * width; g.strokeStyle = style; g.stroke() }
    if (p.under) { // solo en los huecos: no tapa las figuritas
      g.globalCompositeOperation = 'destination-over'
      line(2.2, under)
      line(3.1, glow)
      return
    }
    line(3.1, glow)
    line(2.56, edge, 'butt') // sin puntas redondas no se marcan las uniones
    line(2.1, fill)
    g.globalAlpha = alpha * (m.dab.onBeat ? 1 : 0.8)
    line(m.dab.onBeat ? 0.5 : 0.28, light)
  }

  /** Cinta curva por donde pasó el gesto: brillo, borde, tela y un hilo de luz por el centro. */
  private stroke(m: Growing, alpha: number): void {
    const { width: w, height: h } = this.canvas
    const { fill, glow, edge, light } = this.cloth.get(m.dab.brush)!
    const pts = [...m.dab.trail!, m.dab].map((p) => ({ x: p.x * w, y: p.y * h }))
    const g = this.g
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
    const { width: w, height: h } = this.canvas
    m.steps++
    // Algo mayor que la zona que cuenta como llena, para que no queden rendijas. (El sello lleva margen para el brillo.)
    const r = m.dab.radius * Math.sqrt(w * h) * 1.3 / CORE
    const g = this.g
    g.save()
    if (m.piece) { this.piece(m, m.piece, m.piece.kind === 'shape' ? 0.85 : 0.4 * m.dab.strength); g.restore(); return }
    if (!m.stamp) { this.stroke(m, 0.4 * m.dab.strength); g.restore(); return }
    g.translate(m.dab.x * w, m.dab.y * h)
    g.rotate(m.angle)
    g.globalAlpha = 0.36 * m.dab.strength
    if (m.behind) g.globalCompositeOperation = 'destination-over'
    g.drawImage(m.stamp, -r, -r, r * 2, r * 2)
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
    g.drawImage(this.canvas, 0, 0, c.width, c.height)
    return c
  }

  /** Espacio vacío: el lienzo es transparente y lo oscuro es el fondo de la página. */
  wipe(): void {
    this.growing = []
    this.strokes = []
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
}

/** Mancha irregular con patrón, luz por dentro y un brillo suave alrededor. */
function makeStamp(style: Outfit[Brush]): HTMLCanvasElement {
  const layer = () => {
    const c = document.createElement('canvas')
    c.width = c.height = STAMP
    return [c, c.getContext('2d')!] as const
  }
  const mid = STAMP / 2
  const R = mid * CORE
  const radial = (g: CanvasRenderingContext2D, to: number, color: string, alpha: string, from = 0) => {
    const f = g.createRadialGradient(mid, mid, from, mid, mid, to)
    f.addColorStop(0, color + alpha)
    f.addColorStop(1, `${color}00`)
    g.fillStyle = f
    g.fillRect(0, 0, STAMP, STAMP)
  }

  const [mask, m] = layer()
  m.fillStyle = m.shadowColor = '#fff'
  m.shadowBlur = 4
  const [a, b, q] = [Math.random() * 7, Math.random() * 7, 3 + Math.floor(Math.random() * 3)]
  m.beginPath()
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2
    const r = R * (0.9 + 0.07 * Math.sin(t * q + a) + 0.03 * Math.sin(t * (q + 2) + b))
    m.lineTo(mid + r * Math.cos(t), mid + r * Math.sin(t))
  }
  m.fill()
  for (let i = 0; i < 3; i++) { // salpicaduras sueltas
    const t = Math.random() * 7
    m.beginPath()
    m.arc(mid + R * 1.17 * Math.cos(t), mid + R * 1.17 * Math.sin(t), STAMP * (0.016 + Math.random() * 0.018), 0, 7)
    m.fill()
  }

  const [core, g] = layer()
  paintPattern(g, STAMP, style, STAMP / 7)
  radial(g, R * 0.95, shade(style.color, 0.65), '85')
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(mask, 0, 0)

  const [out, o] = layer()
  radial(o, mid, style.color, '70', R * 0.7)
  o.drawImage(core, 0, 0)
  return out
}
