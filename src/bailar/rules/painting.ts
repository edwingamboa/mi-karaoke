import { Emitter } from '../../shared/events'
import type { Brush, Throw, Trick, TrickKind } from '../body/types'
import { RULES, type RulesConfig } from './config'
import { deal, sameTrick } from './deck'
import { EFFECTS, type EffectId, type EffectLook } from './effects'
import { FIGURES, type Figure, type Spot } from './figures'
import { sideways, Sway, tornado, type Swirl } from './swirl'

/**
 * Tramo de un trazo que cae en el cuadro; x, y y radio en fracciones de él. Viene de los puntos de `trail` (del más
 * antiguo al más reciente) y sigue el gesto. front = va delante: lo demás no lo tapa.
 * look: la esponja (sponge) es el gesto normal; lo demás son efectos. dry = 0–1: a gran velocidad la esponja deja un rastro seco y rayado.
 */
export type Look = 'sponge' | EffectLook
export interface Dab extends Spot { brush: Brush; radius: number; strength: number; trail: Spot[]; look: Look; dry: number; onBeat?: boolean; front?: boolean }

export interface PaintingEvents {
  /** Cuadro nuevo; number empieza en 1. tricks = los que valen en este cuadro. */
  picture: { number: number; tricks: EffectId[] }
  dab: Dab
  /** Acaba de salir un efecto especial. */
  effect: EffectId
  /** 0–1 respecto a un cuadro lleno. Solo orienta. */
  fill: number
  /** Lleva un rato sin pintar casi nada nuevo: conviene darle una idea. */
  stuck: void
  /** Ya está lleno: conviene recordarle que una vuelta lo cambia. Se repite de vez en cuando. */
  full: void
  /** Dio la vuelta con el cuadro casi vacío: sigue en el mismo. */
  soon: void
  /** Dio la vuelta: este cuadro queda tal cual y el siguiente empieza en el acto. */
  completed: { number: number }
  /** Se acabó la canción. keep = el cuadro en curso se guarda, tal como quedó. */
  finished: { keep: boolean }
}

/** Más fina que el trazo más delgado, para que ninguno se cuele entre dos celdas. */
const COLS = 78
const ROWS = 52
const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Remolino en marcha de la cabeza o la cadera. */
interface Swirling { path: Swirl; wide: boolean; k: number; t: number; size: number; points: Spot[][]; told: boolean }

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  /** Los trucos de este cuadro. Los demás movimientos solo pintan con la esponja. */
  tricks: EffectId[] = []
  private cells = new Float32Array(COLS * ROWS)
  /** Lo que ocupan los remolinos. */
  private whirled = new Float32Array(COLS * ROWS)
  /** Ha caído algo de luz en este cuadro. */
  private touched = false
  /** Últimos puntos de cada pincel, para unirlos en un trazo. */
  private paths: Partial<Record<Brush, { points: Spot[]; t: number; size: number }>> = {}
  private clock = 0
  /** Cuánto llevaba pintado el cuadro en cada momento. */
  private marks: { t: number; covered: number }[] = []
  /** Altura de la cadera del personaje en el cuadro: su pincel empieza por ahí. */
  hipLine = 0.735
  private sways = { head: new Sway(), hip: new Sway() }
  private swirls: { head?: Swirling; hip?: Swirling } = {}
  private lastTrick: { t: number; of: Partial<Record<TrickKind, number>> } = { t: -Infinity, of: {} }
  private lastFigure: { t: number; of: Partial<Record<Figure, number>> } = { t: -Infinity, of: {} }
  /** Figuras que se van dibujando, punto a punto. */
  private coming: { at: number; brush: Brush; size: number; points: Spot[]; look: Look; front: boolean }[] = []
  private stuck = { time: 0, from: 0 }
  private remindIn = 0

  /** aspect = ancho / alto del cuadro, para que las manchas sean redondas. */
  constructor(private aspect = 1.2, private cfg: RulesConfig = RULES, private rnd: () => number = Math.random, private draw: typeof deal = deal) { super() }

  /** Parte cubierta de verdad, 0–1. */
  get covered(): number { let n = 0; for (const c of this.cells) n += c; return n / this.cells.length }

  start(): void { this.next() }

  update(dt: number): void {
    if (this.done || dt <= 0) return
    this.clock += dt
    while (this.coming.length && this.coming[0].at <= this.clock) {
      const { brush, size, points, look, front } = this.coming.shift()!
      const p = points.at(-1)!
      this.paint({ brush, ...p, radius: this.cfg.ribbon * size, trail: points.length > 1 ? points.slice(0, -1) : points, look, front })
    }
    if (this.clock - (this.marks.at(-1)?.t ?? -1) >= 0.5) this.marks.push({ t: this.clock, covered: this.covered })
    const now = this.covered
    if (now >= this.cfg.full) {
      if ((this.remindIn -= dt) <= 0) { this.remindIn = this.cfg.remindEvery; this.emit('full', undefined) }
      return
    }
    this.stuck.time += dt
    if (this.stuck.time < this.cfg.stuckAfter) return
    if (now - this.stuck.from < this.cfg.stuckGain) this.emit('stuck', undefined)
    this.stuck = { time: 0, from: now }
  }

  /** onBeat = el gesto cayó en el golpe de la música. */
  throw(t: Throw, onBeat = false): void {
    if (this.done) return
    const middle = t.brush === 'head' || t.brush === 'hip'
    if (middle && this.has(t.brush === 'head' ? 'tornado' : 'top')) { this.whirl(t.brush as 'head' | 'hip', t, onBeat); return }
    const k = 0.5 / this.cfg.reach
    const height = t.brush === 'hip' ? this.hipLine : t.brush === 'head' ? this.hipLine - 0.3 : 0.5
    const place = (q: { x: number; up: number }): Spot => ({ x: clamp(0.5 + q.x * k), y: clamp(height - q.up * k) })
    const p = place(t)
    if (t.from) this.paths[t.brush] = { points: [place(t.from)], t: this.clock, size: this.cfg.tip }
    const path = this.paths[t.brush]
    // Sin principio no hay trazo: se apoya el pincel, sin dejar un punto suelto.
    if (!path || this.clock - path.t > this.cfg.strokeGap) { this.paths[t.brush] = { points: [p], t: this.clock, size: this.cfg.tip }; return }
    const want = 1 + (this.cfg.strong - 1) * (t.power ?? 0)
    const size = path.size + (want - path.size) * 0.3
    this.paths[t.brush] = { points: [...path.points, p].slice(-2), t: this.clock, size }
    this.paint({ brush: t.brush, ...p, radius: this.cfg.radius * size * (onBeat ? this.cfg.onBeat : 1), trail: path.points, look: 'sponge', dry: t.power ?? 0, onBeat })
  }

  private has(id: EffectId): boolean { return this.tricks.some((t) => sameTrick(t, id)) }

  /** Cabeza y cadera: cada vaivén o círculo del cuerpo es una vuelta del remolino. */
  private whirl(brush: 'head' | 'hip', t: Throw, onBeat: boolean): void {
    const { swirl, strong, tip } = this.cfg
    const sway = this.sways[brush]
    const base = t.base ?? 0
    if (t.from) sway.lift(t.from.x - base)
    const turned = sway.move(t.x - base)
    // Al borde entre corto y amplio no cambia a cada rato.
    let now = this.swirls[brush]
    const wide = brush === 'hip' && sway.width > swirl.wide * (now?.wide ? 0.85 : 1)
    if (!now || now.k >= 1 || now.wide !== wide || this.clock - now.t > swirl.gap) {
      const path = this.plan(brush, wide, 0.5 + (base * 0.5) / this.cfg.reach)
      now = this.swirls[brush] = { path, wide, k: 0, t: this.clock, size: tip, points: path.at(0).map((p) => [this.inside(p)]), told: false }
    }
    now.t = this.clock
    now.size += ((1 + (strong - 1) * (t.power ?? 0)) * swirl.size - now.size) * 0.3
    // Un gesto rápido da mucho giro de golpe: se parte en trozos para que siga siendo redondo.
    const parts = Math.max(1, Math.ceil(turned / 0.07))
    for (let i = 0; i < parts && now.k < 1; i++) {
      now.k = Math.min(1, now.k + turned / parts / now.path.loops)
      now.path.at(now.k).forEach((q, arm) => {
        const p = this.inside(q)
        const before = now.points[arm]
        now.points[arm] = [...before, p].slice(-2)
        this.paint({ brush, ...p, radius: this.cfg.ribbon * now.size * (onBeat ? this.cfg.onBeat : 1), trail: before, look: 'ribbon', onBeat, front: true })
      })
    }
    if (!now.told && now.k * now.path.loops > 1.2) { now.told = true; this.emit('effect', brush === 'head' ? 'tornado' : now.wide ? 'spring' : 'top') }
  }

  /** Dónde va el próximo remolino: cerca del cuerpo, y de esos sitios, el menos pintado. */
  private plan(brush: 'head' | 'hip', wide: boolean, body: number): Swirl {
    const { pitch } = this.cfg.swirl
    const a = this.aspect
    const x = Math.max(0.12, Math.min(0.88, body))
    const narrow = 1 / Math.max(1, a)
    const make = (off: number): Swirl => {
      if (wide) return sideways(x, Math.max(0.12, Math.min(0.9, this.hipLine + off * 0.6)), 0.1, pitch.side, a)
      const at = Math.max(0.12, Math.min(0.88, x + off))
      if (brush === 'hip') return tornado(at, this.hipLine - 0.02, 0.96, [0.2 * narrow, 0.05 * narrow], pitch.up, a)
      return tornado(at, this.hipLine - 0.26, 0.05, [0.06 * narrow, 0.19 * narrow], pitch.up, a)
    }
    const score = (w: Swirl, off: number) => { let n = 0; for (let i = 0; i <= 40; i++) for (const p of w.at(i / 40)) n += this.cellAt(this.inside(p), true); return n / 41 / w.at(0).length + Math.abs(off) * 0.4 }
    const options = [0, -0.17, 0.17, -0.32, 0.32].map((off) => { const w = make(off + (this.rnd() - 0.5) * 0.04); return { w, n: score(w, off) } })
    return options.reduce((p, q) => (q.n < p.n ? q : p)).w
  }

  /** El trazo tiene grosor: su centro va algo más adentro. */
  private inside(p: Spot): Spot { const m = this.cfg.ribbon; return { x: Math.max(m, Math.min(1 - m, p.x)), y: Math.max(m, Math.min(1 - m, p.y)) } }

  /** Cada movimiento dibuja su figura donde menos pintado esté. Devuelve si la dibujó. */
  move(m: Figure): boolean {
    const { size, time, rest, restSame } = this.cfg.figure
    const id: EffectId = m === 'left' || m === 'right' ? 'side' : m
    if (this.done || !this.has(id) || this.clock - this.lastFigure.t < rest || this.clock - (this.lastFigure.of[m] ?? -Infinity) < restSame) return false
    this.lastFigure.t = this.lastFigure.of[m] = this.clock
    const tries = Array.from({ length: 5 }, () => {
      const lines = FIGURES[m](this.rnd).map(({ brush, steps, at }) => ({ brush, points: Array.from({ length: steps + 1 }, (_, i) => at(i / steps)).map((p) => this.inside(p)) }))
      const all = lines.flatMap((l) => l.points)
      return { lines, full: all.reduce((n, p) => n + this.cellAt(p), 0) / all.length }
    })
    const { lines } = tries.reduce((a, b) => (b.full < a.full ? b : a))
    for (const { brush, points } of lines) {
      const last = points.length - 1
      for (let i = 1; i <= last; i++) {
        const thin = Math.min(1, this.cfg.tip + 0.17 * Math.min(i - 1, last - i)) // punta fina al empezar y al acabar
        this.coming.push({ at: this.clock + (time * i) / last, brush, size: size * thin, points: points.slice(Math.max(0, i - 2), i + 1), look: 'ribbon', front: false })
      }
    }
    this.coming.sort((a, b) => a.at - b.at)
    this.emit('effect', id)
    return true
  }

  /** Truco: su efecto va delante, para que las esponjas no lo tapen. Devuelve si salió. */
  trick(t: Trick): boolean {
    const { rest, any } = this.cfg.trick
    if (this.done || !this.has(t.kind) || this.clock - this.lastTrick.t < any || this.clock - (this.lastTrick.of[t.kind] ?? -Infinity) < rest[t.kind]) return false
    this.lastTrick.t = this.lastTrick.of[t.kind] = this.clock
    const x = clamp(0.5 + (t.x * 0.5) / this.cfg.reach)
    const lines = EFFECTS[t.kind](t, x, { aspect: this.aspect, rnd: this.rnd, busy: (p) => this.cellAt(this.inside(p), true) })
    for (const { brush, look, points, size, from, time } of lines) {
      const all = points.map((p) => this.inside(p))
      const last = Math.max(1, all.length - 1)
      for (let i = all.length > 1 ? 1 : 0; i < all.length; i++) {
        this.coming.push({ at: this.clock + from + (time * i) / last, brush, look, size: size(i / last), points: all.slice(Math.max(0, i - 2), i + 1), front: true })
      }
    }
    this.coming.sort((a, b) => a.at - b.at)
    this.emit('effect', t.kind)
    return true
  }

  /** front = solo lo que hay delante, que es lo que taparía otro remolino. */
  private cellAt(p: Spot, front = false): number { return (front ? this.whirled : this.cells)[Math.min(ROWS - 1, Math.floor(p.y * ROWS)) * COLS + Math.min(COLS - 1, Math.floor(p.x * COLS))] }

  /** Dio una vuelta entera: guarda este cuadro y empieza otro. Devuelve si cambió. */
  turn(): boolean {
    if (this.done) return false
    if (this.covered < this.cfg.keepFrom) { this.emit('soon', undefined); return false }
    this.emit('completed', { number: this.number })
    this.next()
    return true
  }

  /** late = segundos desde que la música paró de verdad: lo que cayó después no era bailar. */
  finish(late = 0): void {
    if (this.done) return
    this.done = true
    const meant = late > 0 ? (this.marks.findLast((m) => m.t <= this.clock - late)?.covered ?? 0) : this.covered
    this.emit('finished', { keep: meant >= this.cfg.keepFrom || (this.number === 1 && this.touched) })
  }

  private next(): void {
    this.number++
    this.tricks = this.draw(this.rnd, this.tricks)
    this.cells.fill(0)
    this.whirled.fill(0)
    this.touched = false
    this.lastFigure = { t: -Infinity, of: {} }
    this.lastTrick = { t: -Infinity, of: {} }
    this.swirls = {}
    this.paths = {}
    this.coming = []
    this.marks = []
    this.stuck = { time: 0, from: 0 }
    this.remindIn = 0
    this.emit('picture', { number: this.number, tricks: this.tricks })
    this.emit('fill', 0)
  }

  private paint(d: Omit<Dab, 'strength' | 'dry'> & { dry?: number }): void {
    const dab: Dab = { strength: 1, dry: 0, ...d }
    this.fillCells(dab)
    this.touched = true
    this.emit('dab', dab)
    this.emit('fill', Math.min(1, this.covered / this.cfg.full))
  }

  /** Lo que se ve cubierto es lo que cuenta: el centro de la mancha llena y el borde, a medias. */
  private fillCells(d: Dab): void {
    const s = Math.sqrt(this.aspect)
    const from = d.trail.at(-1)!
    const [vx, vy] = [(d.x - from.x) * s, (d.y - from.y) / s]
    const len2 = vx * vx + vy * vy
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const [px, py] = [((c + 0.5) / COLS - from.x) * s, ((r + 0.5) / ROWS - from.y) / s]
        const along = len2 ? clamp((px * vx + py * vy) / len2) : 0 // punto más cercano del trazo
        const k = Math.hypot(px - vx * along, py - vy * along) / d.radius
        if (k < 1) { const i = r * COLS + c; const v = Math.min(1, (1 - k) * 3); this.cells[i] = Math.min(1, this.cells[i] + v); if (d.front) this.whirled[i] = Math.min(1, this.whirled[i] + v) }
      }
    }
  }
}
