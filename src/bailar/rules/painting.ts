import { Emitter } from '../../shared/events'
import type { Brush, Movement, Throw } from '../body/types'
import { RULES, type Level, type RulesConfig } from './config'
import { FIGURES, type Spot } from './figures'

/**
 * Luz que cae en el cuadro; x, y y radio en fracciones de él. Con `trail` es un trazo que viene de esos
 * puntos (del más antiguo al más reciente) y sigue el gesto; sin él, una mancha.
 */
export interface Dab extends Spot { brush: Brush; radius: number; strength: number; trail?: Spot[]; onBeat?: boolean }
export type Zone = 'center' | 'top' | 'bottom' | 'left' | 'right' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
/** Dónde falta luz y qué parte del cuerpo le va bien. */
export interface Guide { zone: Zone; x: number; y: number; brush: Brush }

export interface PaintingEvents {
  /** Cuadro nuevo; number empieza en 1. */
  picture: { number: number; level: number }
  dab: Dab
  /** 0–1 respecto a lo que hace falta. */
  fill: number
  guide: Guide | null
  /** Lleva un rato sin avanzar: conviene decirle qué falta. */
  stuck: Guide
  /** Cuadro lleno. Las manchas que faltaban (rest) las pone el personaje. El siguiente empieza en el acto. */
  completed: { number: number; rest: Dab[] }
  /** Se acabó la canción. keep = el cuadro en curso se guarda, tal como quedó: no se rellena. */
  finished: { keep: boolean }
}

/** Más fina que el trazo más delgado, para que ninguno se cuele entre dos celdas. */
const COLS = 78
const ROWS = 52
const ZONE_IDS: Zone[] = ['topLeft', 'top', 'topRight', 'left', 'center', 'right', 'bottomLeft', 'bottom', 'bottomRight']
const ALL: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']
const clamp = (v: number) => Math.max(0, Math.min(1, v))
interface Rect { x0: number; x1: number; y0: number; y1: number }
/** El trazo tiene grosor: su centro va algo más adentro. */
const inside = (z: Rect, m: number): Rect => ({ x0: z.x0 + m, x1: z.x1 - m, y0: z.y0 + m, y1: z.y1 - m })
const keepIn = (zone: Rect, p: Spot, m: number): Spot => { const z = inside(zone, m); return { x: Math.max(z.x0, Math.min(z.x1, p.x)), y: Math.max(z.y0, Math.min(z.y1, p.y)) } }

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  private cells = new Float32Array(COLS * ROWS)
  /** Ha caído algo de luz en este cuadro. */
  private touched = false
  /** Últimos puntos de cada pincel, para unirlos en un trazo. */
  private paths: Partial<Record<Brush, { points: Spot[]; t: number; size: number }>> = {}
  private clock = 0
  /** Cuánto llevaba pintado el cuadro en cada momento. */
  private marks: { t: number; covered: number }[] = []
  /** Altura de la cadera del personaje en el cuadro: su pincel empieza por ahí. */
  hipLine = 0.735
  /** Franja que está pintando la cadera, y hacia dónde iba. */
  private hip = { up: 0, goal: 0, x: 0.5, dir: 0 }
  private lastFigure: { t: number; of: Partial<Record<Movement, number>> } = { t: -Infinity, of: {} }
  /** Figuras que se van dibujando, punto a punto. */
  private coming: { at: number; brush: Brush; size: number; points: Spot[] }[] = []
  private guide: Guide | null = null
  private guideIn = 0
  private stuck = { time: 0, from: 0 }

  /** aspect = ancho / alto del cuadro, para que las manchas sean redondas. */
  constructor(private aspect = 1.2, private cfg: RulesConfig = RULES, private rnd: () => number = Math.random) { super() }

  get level(): Level { return this.cfg.levels[Math.min(this.number, this.cfg.levels.length) - 1] }
  /** Parte cubierta de verdad, 0–1. */
  get covered(): number { let n = 0; for (const c of this.cells) n += c; return n / this.cells.length }

  start(): void { this.next() }

  update(dt: number): void {
    if (this.done || dt <= 0) return
    this.clock += dt
    while (this.coming.length && this.coming[0].at <= this.clock) {
      const { brush, size, points } = this.coming.shift()!
      const p = points.at(-1)!
      this.paint(brush, p.x, p.y, size, points.slice(0, -1)) // si llena el cuadro, vacía `coming`
    }
    if ((this.guideIn -= dt) <= 0) { this.guideIn = 0.8; this.refreshGuide() }
    if (this.clock - (this.marks.at(-1)?.t ?? -1) >= 0.5) this.marks.push({ t: this.clock, covered: this.covered })
    this.stuck.time += dt
    if (this.stuck.time < this.cfg.stuckAfter) return
    const now = this.covered
    if (now - this.stuck.from < this.cfg.stuckGain) this.emit('stuck', this.guide ?? this.emptiest())
    this.stuck = { time: 0, from: now }
  }

  /** onBeat = el gesto cayó en el golpe de la música. */
  throw(t: Throw, onBeat = false): void {
    if (this.done) return
    const place = (q: { x: number; up: number }): Spot => this.place(t.brush, q)
    if (t.brush === 'hip') this.pickRow(place(t).x)
    const p = place(t)
    if (t.from) this.paths[t.brush] = { points: [place(t.from)], t: this.clock, size: this.cfg.tip }
    const path = this.paths[t.brush]
    // Sin principio no hay trazo: se apoya el pincel, sin dejar un punto suelto.
    if (!path || this.clock - path.t > this.cfg.strokeGap) { this.paths[t.brush] = { points: [p], t: this.clock, size: this.cfg.tip }; return }
    const want = 1 + (this.cfg.strong - 1) * (t.power ?? 0)
    const size = path.size + (want - path.size) * 0.3
    this.paths[t.brush] = { points: [...path.points, p].slice(-2), t: this.clock, size }
    this.paint(t.brush, p.x, p.y, size * (onBeat ? this.cfg.onBeat : 1), path.points, onBeat)
  }

  /** La zona de cada parte, en el cuadro. */
  zone(brush: Brush): Rect {
    const { left, right, middle, bottom } = this.cfg.zones
    if (brush === 'hip') return { x0: 0, x1: 1, y0: middle, y1: bottom }
    if (brush === 'head') return { x0: left, x1: right, y0: 0, y1: middle }
    if (brush === 'handL') return { x0: 0, x1: left, y0: 0, y1: middle }
    if (brush === 'handR') return { x0: right, x1: 1, y0: 0, y1: middle }
    return brush === 'footL' ? { x0: 0, x1: 0.6, y0: bottom, y1: 1 } : { x0: 0.4, x1: 1, y0: bottom, y1: 1 }
  }

  /** Del gesto a su zona: el mismo gesto, el mismo sitio. */
  private place(brush: Brush, q: { x: number; up: number }): Spot {
    const [l, r, low, high] = this.cfg.span[brush]
    const z = inside(this.zone(brush), this.level.radius)
    const kx = clamp((q.x - l) / (r - l))
    const x = z.x0 + (z.x1 - z.x0) * kx
    if (brush === 'hip') return { x, y: Math.max(z.y0, Math.min(z.y1, this.hipBase - this.hip.up - q.up * 0.35)) }
    return { x, y: z.y1 - (z.y1 - z.y0) * clamp((q.up - low) / (high - low)) }
  }

  private get hipBase(): number { return Math.min(this.hipLine, inside(this.zone('hip'), this.level.radius).y1) }

  /** Al cambiar de sentido, la cadera busca la franja más baja que no esté llena, como quien colorea. */
  private pickRow(x: number): void {
    const h = this.hip
    const dir = Math.abs(x - h.x) < 0.004 ? h.dir : Math.sign(x - h.x)
    if (dir !== h.dir) {
      const { step, full } = this.cfg.hipRow
      const top = this.hipBase - inside(this.zone('hip'), this.level.radius).y0
      const rows = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step)
      const filled = (up: number) => { let n = 0; for (let i = -4; i <= 4; i++) n += this.cellAt({ x: clamp(x + (dir * 0.12) + i * 0.03), y: this.hipBase - up }); return n / 9 }
      h.goal = rows.find((up) => filled(up) < full) ?? rows[Math.floor(this.rnd() * rows.length)]
    }
    h.up += (h.goal - h.up) * 0.35
    h.x = x
    h.dir = dir
  }

  /** Cada movimiento dibuja su figura donde menos pintado esté. Devuelve si la dibujó. */
  move(m: Movement): boolean {
    const { size, time, rest, restSame } = this.cfg.figure
    if (this.done || this.clock - this.lastFigure.t < rest || this.clock - (this.lastFigure.of[m] ?? -Infinity) < restSame) return false
    this.lastFigure.t = this.lastFigure.of[m] = this.clock
    const tries = Array.from({ length: 5 }, () => {
      const lines = FIGURES[m](this.rnd, this.cfg.zones, this.hipBase).map(({ brush, steps, at }) => ({ brush, points: Array.from({ length: steps + 1 }, (_, i) => at(i / steps)).map((p) => keepIn(this.zone(brush), p, this.level.radius)) }))
      const all = lines.flatMap((l) => l.points)
      return { lines, full: all.reduce((n, p) => n + this.cellAt(p), 0) / all.length }
    })
    const { lines } = tries.reduce((a, b) => (b.full < a.full ? b : a))
    for (const { brush, points } of lines) {
      const last = points.length - 1
      for (let i = 1; i <= last; i++) {
        const thin = Math.min(1, this.cfg.tip + 0.17 * Math.min(i - 1, last - i)) // punta fina al empezar y al acabar
        this.coming.push({ at: this.clock + (time * i) / last, brush, size: size * thin, points: points.slice(Math.max(0, i - 2), i + 1) })
      }
    }
    this.coming.sort((a, b) => a.at - b.at)
    return true
  }

  private cellAt(p: Spot): number { return this.cells[Math.min(ROWS - 1, Math.floor(p.y * ROWS)) * COLS + Math.min(COLS - 1, Math.floor(p.x * COLS))] }

  /** late = segundos desde que la música paró de verdad: lo que cayó después no era bailar. */
  finish(late = 0): void {
    if (this.done) return
    this.done = true
    const meant = late > 0 ? (this.marks.findLast((m) => m.t <= this.clock - late)?.covered ?? 0) : this.covered
    this.emit('finished', { keep: meant >= this.cfg.keepFrom || (this.number === 1 && this.touched) })
  }

  private next(): void {
    this.number++
    this.cells.fill(0)
    this.touched = false
    this.lastFigure = { t: -Infinity, of: {} }
    this.hip = { up: 0, goal: 0, x: 0.5, dir: 0 }
    this.paths = {}
    this.coming = []
    this.marks = []
    this.stuck = { time: 0, from: 0 }
    this.guide = null
    this.emit('picture', { number: this.number, level: Math.min(this.number, this.cfg.levels.length) })
    this.emit('guide', null)
    this.emit('fill', 0)
  }

  private paint(brush: Brush, x: number, y: number, size: number, trail?: Spot[], onBeat = false): void {
    const dab: Dab = { brush, x, y, radius: this.level.radius * size, strength: 1, trail, onBeat }
    this.fillCells(dab)
    this.touched = true
    this.emit('dab', dab)
    const fill = this.covered / this.level.goal
    this.emit('fill', Math.min(1, fill))
    if (fill < 1) return
    this.emit('completed', { number: this.number, rest: this.complete() })
    this.next() // sin parar: el baile sigue en el cuadro nuevo
  }

  /** Lo que se ve cubierto es lo que cuenta: el centro de la mancha llena y el borde, a medias. */
  private fillCells(d: Dab): void {
    const s = Math.sqrt(this.aspect)
    const from = d.trail?.at(-1) ?? d
    const [vx, vy] = [(d.x - from.x) * s, (d.y - from.y) / s]
    const len2 = vx * vx + vy * vy
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const [px, py] = [((c + 0.5) / COLS - from.x) * s, ((r + 0.5) / ROWS - from.y) / s]
        const along = len2 ? clamp((px * vx + py * vy) / len2) : 0 // punto más cercano del trazo
        const k = Math.hypot(px - vx * along, py - vy * along) / d.radius
        if (k < 1) { const i = r * COLS + c; this.cells[i] = Math.min(1, this.cells[i] + d.strength * Math.min(1, (1 - k) * 3)) }
      }
    }
  }

  /** Las manchas que hacen falta para que no quede ningún hueco. */
  private complete(): Dab[] {
    const out: Dab[] = []
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] >= 0.9) continue
      const d: Dab = { brush: ALL[Math.floor(this.rnd() * ALL.length)], x: ((i % COLS) + 0.5) / COLS, y: (Math.floor(i / COLS) + 0.5) / ROWS, radius: 0.1, strength: 1 }
      this.fillCells(d)
      out.push(d)
    }
    return out
  }

  private rect(z: Zone): Rect {
    const { left, right, middle, bottom } = this.cfg.zones
    const i = ZONE_IDS.indexOf(z)
    return { x0: [0, left, right][i % 3], x1: [left, right, 1][i % 3], y0: [0, middle, bottom][Math.floor(i / 3)], y1: [middle, bottom, 1][Math.floor(i / 3)] }
  }

  private zoneFill(z: Zone): number {
    const { x0, x1, y0, y1 } = this.rect(z)
    let sum = 0
    let n = 0
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const [x, y] = [(c + 0.5) / COLS, (r + 0.5) / ROWS]
      if (x >= x0 && x < x1 && y >= y0 && y < y1) { sum += this.cells[r * COLS + c]; n++ }
    }
    return sum / n
  }

  private emptiest(): Guide {
    // La pista no salta de un sitio a otro por una diferencia mínima.
    const score = (z: Zone) => this.zoneFill(z) - (z === this.guide?.zone ? 0.15 : 0)
    const zone = ZONE_IDS.reduce((a, b) => (score(b) < score(a) ? b : a))
    const { x0, x1, y0, y1 } = this.rect(zone)
    const row = Math.floor(ZONE_IDS.indexOf(zone) / 3)
    const x = (x0 + x1) / 2
    const brush: Brush = row === 1 ? 'hip' : row === 2 ? (x < 0.5 || (x === 0.5 && this.rnd() < 0.5) ? 'footL' : 'footR') : zone === 'top' ? 'head' : x < 0.5 ? 'handL' : 'handR'
    return { zone, x, y: (y0 + y1) / 2, brush }
  }

  private refreshGuide(): void {
    const next = this.covered / this.level.goal >= this.cfg.guideFrom || this.guide ? this.emptiest() : null
    if (next?.zone === this.guide?.zone) return
    this.guide = next
    this.emit('guide', next)
  }
}
