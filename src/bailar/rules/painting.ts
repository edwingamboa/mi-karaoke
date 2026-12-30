import { Emitter } from '../../shared/events'
import type { Brush, Throw, Trick } from '../body/types'
import { RULES, type RulesConfig } from './config'
import type { BadgeId } from './badges'
import { DEFAULT_CHANGES, type Change, type Changes } from './changes'
import { CHALLENGES, nextChallenge, type ChallengeId } from './challenges'

/** Punto del cuadro, 0–1; y hacia abajo. */
export interface Spot { x: number; y: number }
/**
 * Tramo de un trazo de esponja; x, y y radio en fracciones del cuadro. Viene de los puntos de `trail` (del más
 * antiguo al más reciente) y sigue el gesto. dry = 0–1: a gran velocidad la esponja deja un rastro seco y rayado.
 */
export interface Dab extends Spot { brush: Brush; radius: number; trail: Spot[]; dry: number; onBeat?: boolean }

export interface PaintingEvents {
  /** Lienzo nuevo; number empieza en 1. change = qué cambia con él; challenge ya es el de ahora. */
  picture: { number: number; challenge: ChallengeId; change: Change }
  dab: Dab
  /** Ganó una insignia. trick = el gesto, si fue uno. change = qué cambia con ella, en el mismo lienzo. */
  badge: { id: BadgeId; trick?: Trick; challenge: ChallengeId; change: Change }
  /** 0–1 respecto a un cuadro lleno. Solo orienta. */
  fill: number
  /** Lleva un rato sin pintar casi nada nuevo: conviene darle una idea. */
  stuck: void
  /** Ya está lleno: conviene recordarle que una vuelta lo cambia. Se repite de vez en cuando. */
  full: void
  /** Dio la vuelta con el cuadro casi vacío: sigue en el mismo. */
  soon: void
  /** Dio la vuelta: este cuadro queda tal cual y el siguiente empieza en el acto. */
  completed: { number: number; badges: readonly BadgeId[] }
  /** Se acabó la canción. keep = el cuadro en curso se guarda, tal como quedó. */
  finished: { keep: boolean; badges: readonly BadgeId[] }
}

/** Más fina que el trazo más delgado, para que ninguno se cuele entre dos celdas. */
const COLS = 78
const ROWS = 52
const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  /** Insignias ganadas en este cuadro. */
  earned: BadgeId[] = []
  /** Reto de ahora: cambia con el lienzo o con las insignias, según `changes`. */
  challenge: ChallengeId = 'all'
  private played: ChallengeId[] = []
  private cells = new Float32Array(COLS * ROWS)
  /** Ha caído algo de luz en este cuadro. */
  private touched = false
  /** Últimos puntos de cada pincel, para unirlos en un trazo. */
  private paths: Partial<Record<Brush, { points: Spot[]; t: number; size: number }>> = {}
  private clock = 0
  /**
   * Lo pintado, medido con la meta del reto que había al pintarlo (1 = la cumplió): lleno, y bastante para guardarlo.
   * Así, al cambiar de reto a mitad de cuadro, lo de antes no vale de golpe más ni menos.
   */
  private full = 0
  private kept = 0
  private before = 0
  /** Cuánto llevaba para guardarlo en cada momento. */
  private marks: { t: number; kept: number }[] = []
  private stuck = { time: 0, from: 0 }
  private remindIn = 0

  /** aspect = ancho / alto del cuadro, para que las manchas sean redondas. */
  constructor(private aspect = 1.2, private cfg: RulesConfig = RULES, private rnd: () => number = Math.random, private changes: Changes = DEFAULT_CHANGES) { super() }

  /** Parte cubierta de verdad, 0–1. */
  get covered(): number { let n = 0; for (const c of this.cells) n += c; return n / this.cells.length }

  /** Ya hay cuadro: no está casi vacío. */
  get enough(): boolean { return this.kept >= 1 }

  /** Lo que se pide en este reto. */
  private get rule() { return this.cfg.challenge[this.challenge] }

  /** Esa parte pinta en este cuadro. */
  active(brush: Brush): boolean { return CHALLENGES[this.challenge].includes(brush) }

  start(): void {
    this.dare()
    this.next({ colors: true, challenge: true })
  }

  update(dt: number): void {
    if (this.done || dt <= 0) return
    this.clock += dt
    if (this.clock - (this.marks.at(-1)?.t ?? -1) >= 0.5) this.marks.push({ t: this.clock, kept: this.kept })
    const now = this.full
    if (now >= 1) {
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
    if (this.done || !this.active(t.brush)) return
    const p = this.place(t)
    if (t.from) this.paths[t.brush] = { points: [this.place(t.from)], t: this.clock, size: this.cfg.tip }
    const path = this.paths[t.brush]
    // Sin principio no hay trazo: se apoya el pincel, sin dejar un punto suelto.
    if (!path || this.clock - path.t > this.cfg.strokeGap) { this.paths[t.brush] = { points: [p], t: this.clock, size: this.cfg.tip }; return }
    const want = 1 + (this.cfg.strong - 1) * (t.power ?? 0)
    const size = path.size + (want - path.size) * 0.3
    this.paths[t.brush] = { points: [...path.points, p].slice(-2), t: this.clock, size }
    this.paint({ brush: t.brush, ...p, radius: this.cfg.radius * this.rule.size * size * (onBeat ? this.cfg.onBeat : 1), trail: path.points, dry: t.power ?? 0, onBeat })
  }

  /** De −1…1 a 0–1 del cuadro. Lo que se sale no se ve: así no quedan rayas pegadas al borde. */
  place(q: { x: number; up: number }): Spot {
    return { x: 0.5 + q.x / 2, y: 0.5 - q.up / 2 }
  }

  /** Hizo un gesto de insignia: cada una cuenta una vez por cuadro. Devuelve si la ganó. */
  trick(t: Trick): boolean { return this.win(t.kind, t) }

  win(id: BadgeId, trick?: Trick): boolean {
    if (this.done || this.earned.includes(id)) return false
    this.earned.push(id)
    const change = this.changes.badge
    if (change.challenge) this.dare()
    this.emit('badge', { id, trick, challenge: this.challenge, change })
    return true
  }

  /** Dio una vuelta entera: guarda este cuadro y empieza otro lienzo. Devuelve si cambió. */
  turn(): boolean {
    if (this.done) return false
    if (!this.enough) { this.emit('soon', undefined); return false }
    this.emit('completed', { number: this.number, badges: this.earned })
    if (this.changes.canvas.challenge) this.dare()
    this.next(this.changes.canvas)
    return true
  }

  /** late = segundos desde que la música paró de verdad: lo que cayó después no era bailar. */
  finish(late = 0): void {
    if (this.done) return
    this.done = true
    const meant = late > 0 ? (this.marks.findLast((m) => m.t <= this.clock - late)?.kept ?? 0) : this.kept
    this.emit('finished', { keep: meant >= 1 || (this.touched && this.number === 1), badges: this.earned })
  }

  /** Otro reto. */
  private dare(): void {
    this.challenge = nextChallenge(this.rnd, this.played)
    this.played.push(this.challenge)
  }

  private next(change: Change): void {
    this.number++
    this.earned = []
    this.cells.fill(0)
    this.touched = false
    this.full = this.kept = this.before = 0
    this.paths = {}
    this.marks = []
    this.stuck = { time: 0, from: 0 }
    this.remindIn = 0
    this.emit('picture', { number: this.number, challenge: this.challenge, change })
    this.emit('fill', 0)
  }

  private paint(dab: Dab): void {
    this.fillCells(dab)
    this.touched = true
    const now = this.covered
    this.full += (now - this.before) / this.rule.full
    this.kept += (now - this.before) / this.rule.keepFrom
    this.before = now
    this.emit('dab', dab)
    this.emit('fill', Math.min(1, this.full))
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
        if (k < 1) { const i = r * COLS + c; const v = Math.min(1, (1 - k) * 3); this.cells[i] = Math.min(1, this.cells[i] + v) }
      }
    }
  }
}
