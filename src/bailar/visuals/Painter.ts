import type { Brush } from '../body/types'
import type { Dab } from '../rules/painting'
import { paintPattern, shade, type Outfit } from './outfit'

/** Mancha a medio aparecer. */
interface Growing { dab: Dab; stamp: HTMLCanvasElement; angle: number; wait: number; t: number; steps: number }

const STAMP = 280
const VARIANTS = 3
/** Parte del sello que es mancha; el resto es el brillo que deja alrededor. */
const CORE = 0.74
/** Cada mancha aparece poco a poco, en estos pasos: luz suave, sin destellos. */
const STEPS = 6
const GROW_MS = 260
const DARK = '#07070f'

/**
 * El cuadro. Es un lienzo 2D detrás del de Phaser: la pintura se queda sola (no hay que
 * repintarla en cada fotograma) y el collage final es una simple copia.
 */
export class Painter {
  readonly canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private stamps = new Map<Brush, HTMLCanvasElement[]>()
  private growing: Growing[] = []

  resize(width: number, height: number): void {
    this.canvas.width = width
    this.canvas.height = height
    this.wipe()
  }

  setOutfit(outfit: Outfit): void {
    this.flush()
    for (const [brush, style] of Object.entries(outfit) as [Brush, Outfit[Brush]][]) {
      this.stamps.set(brush, Array.from({ length: VARIANTS }, () => makeStamp(style)))
    }
  }

  add(dab: Dab, waitMs = 0): void {
    const variants = this.stamps.get(dab.brush)!
    this.growing.push({ dab, stamp: variants[Math.floor(Math.random() * VARIANTS)], angle: Math.random() * 7, wait: waitMs, t: 0, steps: 0 })
  }

  step(dtMs: number): void {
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
    for (const m of this.growing) while (m.steps < STEPS) this.stamp(m)
    this.growing = []
  }

  private stamp(m: Growing): void {
    const { width: w, height: h } = this.canvas
    m.steps++
    // Algo mayor que la zona que cuenta como llena, para que no queden rendijas. (El sello lleva margen para el brillo.)
    const r = m.dab.radius * Math.sqrt(w * h) * 1.3 / CORE
    const g = this.g
    g.save()
    g.translate(m.dab.x * w, m.dab.y * h)
    g.rotate(m.angle)
    g.globalAlpha = 0.36 * m.dab.strength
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
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.canvas, 0, 0, c.width, c.height)
    return c
  }

  /** Espacio oscuro y vacío. */
  wipe(): void {
    this.growing = []
    this.g.globalAlpha = 1
    this.g.fillStyle = DARK
    this.g.fillRect(0, 0, this.canvas.width, this.canvas.height)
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
