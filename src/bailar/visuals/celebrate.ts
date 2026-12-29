import type { Brush, Trick } from '../body/types'
import type { BadgeId } from '../rules/badges'
import type { Spot } from '../rules/painting'
import { EFFECTS, type EffectLook } from './effects'
import { paintPattern, shade, type Outfit } from './outfit'

/** Grosor de las cintas, en fracciones del cuadro. */
const RIBBON = 0.0155
/** Cada trozo aparece poco a poco, en estos pasos: luz suave, sin destellos. */
const STEPS = 6
const GROW_MS = 260
/** Lo que se queda a la vista una vez entero, y lo que tarda en irse. */
const HOLD_MS = 1300
const FADE_MS = 700
/** Transparencia del efecto entero: se ve, y el dibujo de debajo también. */
const VEIL = 0.5

interface Piece { brush: Brush; look: EffectLook; r: number; trail: Spot[]; at: number; steps: number }
interface Show { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; cloth: Record<Brush, Cloth>; pieces: Piece[]; t: number; until: number }
interface Cloth { fill: CanvasPattern; glow: string; edge: string; light: string }

/**
 * El efecto de cada insignia, al ganarla. Cada uno tiene su propio lienzo, entre el cuadro y el personaje, que se
 * desvanece y se quita: el dibujo de quien baila no se toca, ni sale el efecto en la galería.
 */
export class Celebration {
  private shows: Show[] = []

  /** after = el lienzo del cuadro. */
  constructor(private after: HTMLCanvasElement) {}

  play(id: BadgeId, trick: Trick | undefined, outfit: Outfit): void {
    const { width: w, height: h } = this.after
    const canvas = document.createElement('canvas')
    canvas.className = 'effect'
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d')!
    const side = Math.max(w, h, 1)
    const cloth = Object.fromEntries((Object.keys(outfit) as Brush[]).map((b) => {
      const c = document.createElement('canvas')
      c.width = c.height = side
      paintPattern(c.getContext('2d')!, side, outfit[b], side / 38)
      const { color } = outfit[b]
      return [b, { fill: g.createPattern(c, 'no-repeat')!, glow: `${color}30`, edge: shade(color, -0.5), light: shade(color, 0.85) }]
    })) as Record<Brush, Cloth>
    const x = Math.max(0, Math.min(1, 0.5 + (trick?.x ?? 0) / 2))
    const pieces = EFFECTS[id](trick ?? { power: 0.5 }, x, { aspect: w / h, rnd: Math.random }).flatMap(({ brush, look, points, size, from, time }) => {
      const last = Math.max(1, points.length - 1)
      const out: Piece[] = []
      for (let i = points.length > 1 ? 1 : 0; i < points.length; i++) {
        out.push({ brush, look, r: RIBBON * size(i / last) * Math.sqrt(w * h), trail: points.slice(Math.max(0, i - 2), i + 1).map((p) => ({ x: p.x * w, y: p.y * h })), at: (from + (time * i) / last) * 1000, steps: 0 })
      }
      return out
    }).sort((a, b) => a.at - b.at)
    if (!pieces.length) return
    canvas.style.opacity = String(VEIL)
    this.after.after(canvas)
    this.shows.push({ canvas, g, cloth, pieces, t: 0, until: pieces.at(-1)!.at + GROW_MS + HOLD_MS })
  }

  clear(): void { for (const s of this.shows) s.canvas.remove(); this.shows = [] }

  step(ms: number): void {
    this.shows = this.shows.filter((s) => {
      s.t += ms
      for (const p of s.pieces) {
        if (p.at > s.t) break
        const until = Math.min(STEPS, Math.ceil(((s.t - p.at) / GROW_MS) * STEPS))
        while (p.steps < until) { p.steps++; stamp(s, p) }
      }
      s.canvas.style.opacity = String(VEIL * Math.max(0, Math.min(1, 1 - (s.t - s.until) / FADE_MS)))
      if (s.t < s.until + FADE_MS) return true
      s.canvas.remove()
      return false
    })
  }
}

const ALPHA = 0.4

function stamp({ g, cloth }: Show, { brush, look, r, trail }: Piece): void {
  const c = cloth[brush]
  const end = trail.at(-1)!
  g.lineJoin = 'round'
  if (look === 'drop') { // gota redonda, con su brillo
    const circle = (x: number, y: number, q: number, style: string | CanvasPattern, a: number) => { g.globalAlpha = a; g.fillStyle = style; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill() }
    circle(end.x, end.y, r * 1.18, c.edge, ALPHA)
    circle(end.x, end.y, r, c.fill, ALPHA)
    circle(end.x - r * 0.32, end.y - r * 0.34, r * 0.24, c.light, ALPHA * 0.9)
    return
  }
  const line = (width: number, style: string | CanvasPattern, cap: CanvasLineCap, a: number) => { g.lineWidth = width; g.strokeStyle = style; g.lineCap = cap; g.globalAlpha = a; g.stroke() }
  g.beginPath()
  if (look !== 'ribbon') { // la estatua, o su contorno: los tramos se funden
    for (const p of trail) g.lineTo(p.x, p.y)
    g.lineTo(end.x + 0.01, end.y)
    line(r * 2, look === 'rim' ? '#fff' : c.fill, 'round', ALPHA)
    return
  }
  // Cinta curva: brillo, borde, tela y un hilo de luz por el centro.
  if (trail.length === 3) {
    const [a, b, d] = trail
    g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2)
    g.quadraticCurveTo(b.x, b.y, (b.x + d.x) / 2, (b.y + d.y) / 2)
    g.lineTo(d.x, d.y)
  } else { g.moveTo(trail[0].x, trail[0].y); g.lineTo(end.x + 0.01, end.y) }
  // Borde e hilo van sin puntas redondas: así no se marcan las uniones.
  line(r * 3.1, c.glow, 'round', ALPHA)
  line(r * 2.44, c.edge, 'butt', ALPHA)
  line(r * 2.16, c.fill, 'round', ALPHA)
  line(r * 0.24, c.light, 'butt', ALPHA * 0.85)
}
