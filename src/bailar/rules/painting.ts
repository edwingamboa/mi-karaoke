import { Emitter } from '../../shared/events'
import type { Brush, Movement, Throw } from '../body/types'
import { RULES, type Level, type RulesConfig } from './config'

/** Mancha de luz. x, y y radio en fracciones del cuadro. */
export interface Dab { brush: Brush; x: number; y: number; radius: number; strength: number }
export type Zone = 'top' | 'bottom' | 'left' | 'right' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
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
  /** Cuadro lleno. Las manchas que faltaban (rest) las pone el panda. */
  completed: { number: number; rest: Dab[] }
  /** Se acabó la canción. rest = null si el cuadro a medias no se guarda. */
  finished: { rest: Dab[] | null }
}

const COLS = 18
const ROWS = 12
const ZONES: Record<Zone, { x: number; y: number }> = {
  topLeft: { x: 0.12, y: 0.13 }, top: { x: 0.5, y: 0.1 }, topRight: { x: 0.88, y: 0.13 },
  left: { x: 0.1, y: 0.5 }, right: { x: 0.9, y: 0.5 },
  bottomLeft: { x: 0.12, y: 0.87 }, bottom: { x: 0.5, y: 0.9 }, bottomRight: { x: 0.88, y: 0.87 },
}
const ALL: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']
const HIGH: Brush[] = ['handL', 'handR', 'head']
const LOW: Brush[] = ['footL', 'footR', 'hip']
const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  private cells = new Float32Array(COLS * ROWS)
  private showing = 0
  private at: Partial<Record<Brush, { x: number; y: number }>> = {}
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
    if (this.showing > 0) { if ((this.showing -= dt) <= 0) this.next(); return }
    if ((this.guideIn -= dt) <= 0) { this.guideIn = 0.8; this.refreshGuide() }
    this.stuck.time += dt
    if (this.stuck.time < this.cfg.stuckAfter) return
    const now = this.covered
    if (now - this.stuck.from < this.cfg.stuckGain) this.emit('stuck', this.guide ?? this.emptiest())
    this.stuck = { time: 0, from: now }
  }

  throw(t: Throw): void {
    if (this.done || this.showing > 0) return
    const { reachX, reachUp } = this.level
    const p = { x: clamp(0.5 + t.x / reachX / 2), y: clamp(0.94 - (t.up / reachUp) * 0.9) }
    this.at[t.brush] = p
    this.paint(t.brush, p.x, p.y, 1)
  }

  /** Los movimientos grandes, manchas grandes. */
  move(m: Movement): void {
    if (this.done || this.showing > 0) return
    for (const b of m === 'armsUp' ? ['handL', 'handR'] as const : m === 'jump' ? ['footL', 'footR', 'head'] as const : ['hip', 'footL', 'footR'] as const) {
      const p = this.at[b]
      if (p && this.showing <= 0) this.paint(b, p.x, p.y, this.cfg.splash)
    }
  }

  finish(): void {
    if (this.done) return
    this.done = true
    const keep = this.showing > 0 || this.number === 1 || this.covered >= this.cfg.keepFrom
    this.emit('finished', { rest: keep ? (this.showing > 0 ? [] : this.complete()) : null })
  }

  private next(): void {
    this.showing = 0
    this.number++
    this.cells.fill(0)
    this.stuck = { time: 0, from: 0 }
    this.guide = null
    this.emit('picture', { number: this.number, level: Math.min(this.number, this.cfg.levels.length) })
    this.emit('guide', null)
    this.emit('fill', 0)
  }

  private paint(brush: Brush, x: number, y: number, size: number): void {
    const right = !this.level.zones || (y < 0.34 ? HIGH : y > 0.66 ? LOW : ALL).includes(brush)
    const dab: Dab = { brush, x, y, radius: this.level.radius * size, strength: right ? 1 : this.cfg.wrongPart }
    this.fillCells(dab)
    this.emit('dab', dab)
    const fill = this.covered / this.level.goal
    this.emit('fill', Math.min(1, fill))
    if (fill < 1) return
    this.showing = this.cfg.show
    this.guide = null
    this.emit('guide', null)
    this.emit('completed', { number: this.number, rest: this.complete() })
  }

  /** Lo que se ve cubierto es lo que cuenta: el centro de la mancha llena y el borde, a medias. */
  private fillCells(d: Dab): void {
    const s = Math.sqrt(this.aspect)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = Math.hypot(((c + 0.5) / COLS - d.x) * s, ((r + 0.5) / ROWS - d.y) / s) / d.radius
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
    return { zone, x, y, brush: y > 0.66 ? `foot${side}` : `hand${side}` }
  }

  private refreshGuide(): void {
    const next = this.covered / this.level.goal >= this.cfg.guideFrom || this.guide ? this.emptiest() : null
    if (next?.zone === this.guide?.zone) return
    this.guide = next
    this.emit('guide', next)
  }
}
