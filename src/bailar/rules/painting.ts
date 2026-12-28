import { Emitter } from '../../shared/events'
import type { Brush, Movement, Throw } from '../body/types'
import { RULES, type Level, type RulesConfig } from './config'

interface Spot { x: number; y: number }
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
  /** Cuadro lleno. Las manchas que faltaban (rest) las pone el personaje. */
  completed: { number: number; rest: Dab[] }
  /** Se acabó la canción. keep = el cuadro en curso se guarda, tal como quedó: no se rellena. */
  finished: { keep: boolean }
}

/** Más fina que el trazo más delgado, para que ninguno se cuele entre dos celdas. */
const COLS = 60
const ROWS = 40
const ZONES: Record<Zone, { x: number; y: number }> = {
  topLeft: { x: 0.12, y: 0.13 }, top: { x: 0.5, y: 0.1 }, topRight: { x: 0.88, y: 0.13 },
  left: { x: 0.1, y: 0.5 }, center: { x: 0.5, y: 0.5 }, right: { x: 0.9, y: 0.5 },
  bottomLeft: { x: 0.12, y: 0.87 }, bottom: { x: 0.5, y: 0.9 }, bottomRight: { x: 0.88, y: 0.87 },
}
const ALL: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']
const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  private cells = new Float32Array(COLS * ROWS)
  private showing = 0
  /** Ha caído algo de luz en este cuadro. */
  private touched = false
  /** Últimos puntos de cada pincel, para unirlos en un trazo. */
  private paths: Partial<Record<Brush, { points: Spot[]; t: number; size: number }>> = {}
  private clock = 0
  /** Cuánto llevaba pintado el cuadro en cada momento. */
  private marks: { t: number; covered: number }[] = []
  /** Trazos que se dibujan solos (giros y laterales), punto a punto. */
  private coming: { at: number; brush: Brush; size: number; points: Spot[] }[] = []
  private guide: Guide | null = null
  private guideIn = 0
  private stuck = { time: 0, from: 0 }

  /** aspect = ancho / alto del cuadro, para que las manchas sean redondas. */
  constructor(private aspect = 1.2, private cfg: RulesConfig = RULES, private rnd: () => number = Math.random) { super() }

  get level(): Level { return this.cfg.levels[Math.min(this.number, this.cfg.levels.length) - 1] }
  /** Parte cubierta de verdad, 0–1. */
  get covered(): number { let n = 0; for (const c of this.cells) n += c; return n / this.cells.length }
  get isShowing(): boolean { return this.showing > 0 }

  start(): void { this.next() }

  update(dt: number): void {
    if (this.done || dt <= 0) return
    this.clock += dt
    while (this.coming.length && this.coming[0].at <= this.clock) {
      const { brush, size, points } = this.coming.shift()!
      const p = points.at(-1)!
      this.paint(brush, p.x, p.y, size, points.slice(0, -1)) // si llena el cuadro, vacía `coming`
    }
    if (this.showing > 0) { if ((this.showing -= dt) <= 0) this.next(); return }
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
    if (this.done || this.showing > 0) return
    const k = 0.5 / this.level.reach
    const p = { x: clamp(0.5 + t.x * k), y: clamp(0.5 - t.up * k) }
    const path = this.paths[t.brush]
    const last = path?.points.at(-1)
    const joined = path && last && this.clock - path.t <= this.cfg.strokeGap && Math.hypot(p.x - last.x, p.y - last.y) <= this.cfg.strokeJump
    const trail = joined ? path.points : []
    // Dentro de un trazo el grosor cambia poco a poco, como al apretar un pincel.
    const want = 1 + (this.cfg.strong - 1) * (t.power ?? 0)
    const size = joined ? (path.size + want) / 2 : want
    this.paths[t.brush] = { points: [...trail, p].slice(-2), t: this.clock, size }
    this.paint(t.brush, p.x, p.y, size * (onBeat ? this.cfg.onBeat : 1), trail, onBeat)
  }

  /** Los movimientos grandes, manchas grandes. */
  move(m: Movement): void {
    if (this.done || this.showing > 0) return
    if (m === 'spin') { this.swirl(); return }
    if (m === 'left' || m === 'right') { this.sweep(m === 'left' ? -1 : 1); return }
    for (const b of m === 'armsUp' ? ['handL', 'handR'] as const : m === 'jump' ? ['footL', 'footR', 'head'] as const : ['hip', 'footL', 'footR'] as const) {
      const p = this.paths[b]?.points.at(-1)
      if (p && this.showing <= 0) this.paint(b, p.x, p.y, this.cfg.splash)
    }
  }

  /** Dos espirales opuestas que se abren desde el centro. */
  private swirl(): void {
    const { size, time } = this.cfg.swirl
    const start = this.rnd() * Math.PI * 2
    for (const [brush, half] of [['handL', 0], ['handR', Math.PI]] as const) {
      this.draw(brush, size, time, 18, (k) => {
        const a = start + half + k * Math.PI * 2.3
        const r = 0.08 + 0.38 * k
        return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) }
      })
    }
  }

  /** Un trazo alto y otro bajo, del centro al borde, cada vez a otra altura. */
  private sweep(dir: -1 | 1): void {
    const { size, time } = this.cfg.sweep
    const side = dir < 0 ? 'L' : 'R'
    for (const [brush, middle] of [[`hand${side}`, 0.3], [`foot${side}`, 0.7]] as const) {
      const y = middle + (this.rnd() - 0.5) * 0.36
      this.draw(brush, size, time, 5, (k) => ({ x: 0.5 + dir * (0.06 + 0.42 * k), y: clamp(y - 0.05 * Math.sin(k * Math.PI)) }))
    }
  }

  private draw(brush: Brush, size: number, time: number, steps: number, at: (k: number) => Spot): void {
    const line = Array.from({ length: steps + 1 }, (_, i) => at(i / steps))
    for (let i = 1; i <= steps; i++) this.coming.push({ at: this.clock + (time * i) / steps, brush, size, points: line.slice(Math.max(0, i - 2), i + 1) })
    this.coming.sort((a, b) => a.at - b.at)
  }

  /** late = segundos desde que la música paró de verdad: lo que cayó después no era bailar. */
  finish(late = 0): void {
    if (this.done) return
    this.done = true
    const meant = late > 0 ? (this.marks.findLast((m) => m.t <= this.clock - late)?.covered ?? 0) : this.covered
    this.emit('finished', { keep: this.showing > 0 || meant >= this.cfg.keepFrom || (this.number === 1 && this.touched) })
  }

  private next(): void {
    this.showing = 0
    this.number++
    this.cells.fill(0)
    this.touched = false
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
    this.showing = this.cfg.show
    this.coming = []
    this.guide = null
    this.emit('guide', null)
    this.emit('completed', { number: this.number, rest: this.complete() })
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

  private zoneFill(z: Zone): number {
    const { x, y } = ZONES[z]
    let sum = 0
    let n = 0
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (Math.abs((c + 0.5) / COLS - x) < 0.17 && Math.abs((r + 0.5) / ROWS - y) < 0.17) { sum += this.cells[r * COLS + c]; n++ }
    }
    return sum / n
  }

  private emptiest(): Guide {
    // La pista no salta de un sitio a otro por una diferencia mínima.
    const score = (z: Zone) => this.zoneFill(z) - (z === this.guide?.zone ? 0.15 : 0)
    const zone = (Object.keys(ZONES) as Zone[]).reduce((a, b) => (score(b) < score(a) ? b : a))
    const { x, y } = ZONES[zone]
    const side = x < 0.5 ? 'L' : 'R'
    return { zone, x, y, brush: zone === 'center' ? 'hip' : y > 0.66 ? `foot${side}` : `hand${side}` }
  }

  private refreshGuide(): void {
    const next = this.covered / this.level.goal >= this.cfg.guideFrom || this.guide ? this.emptiest() : null
    if (next?.zone === this.guide?.zone) return
    this.guide = next
    this.emit('guide', next)
  }
}
