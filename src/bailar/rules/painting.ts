import { Emitter } from '../../shared/events'
import type { Brush, Throw, Trick } from '../body/types'
import { RULES, type RulesConfig } from './config'
import { nextBadge, type BadgeId } from './badges'
import { CHALLENGES, nextChallenge, type ChallengeId } from './challenges'

/** Punto del cuadro, 0–1; y hacia abajo. */
export interface Spot { x: number; y: number }
/**
 * Tramo de un trazo de esponja; x, y y radio en fracciones del cuadro. Viene de los puntos de `trail` (del más
 * antiguo al más reciente) y sigue el gesto. dry = 0–1: a gran velocidad la esponja deja un rastro seco y rayado.
 */
export interface Dab extends Spot { brush: Brush; radius: number; trail: Spot[]; dry: number; onBeat?: boolean }

export interface PaintingEvents {
  /** Cuadro nuevo; number empieza en 1. goal = la insignia que se puede ganar en él; challenge = qué partes pintan. */
  picture: { number: number; goal: BadgeId; challenge: ChallengeId }
  dab: Dab
  /** Ganó la insignia de este cuadro. */
  badge: BadgeId
  /** 0–1 respecto a un cuadro lleno. Solo orienta. */
  fill: number
  /** Lleva un rato sin pintar casi nada nuevo: conviene darle una idea. */
  stuck: void
  /** Ya está lleno: conviene recordarle que una vuelta lo cambia. Se repite de vez en cuando. */
  full: void
  /** Dio la vuelta con el cuadro casi vacío: sigue en el mismo. */
  soon: void
  /** Dio la vuelta: este cuadro queda tal cual y el siguiente empieza en el acto. */
  completed: { number: number; badge: BadgeId | null }
  /** Se acabó la canción. keep = el cuadro en curso se guarda, tal como quedó. */
  finished: { keep: boolean; badge: BadgeId | null }
}

/** Más fina que el trazo más delgado, para que ninguno se cuele entre dos celdas. */
const COLS = 78
const ROWS = 52
const clamp = (v: number) => Math.max(0, Math.min(1, v))

/** Los cuadros de una canción. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Painting extends Emitter<PaintingEvents> {
  number = 0
  done = false
  /** La insignia que se puede ganar en este cuadro, y si ya la ganó. */
  goal: BadgeId | null = null
  earned = false
  /** Reto de este cuadro. */
  challenge: ChallengeId = 'all'
  private played: ChallengeId[] = []
  /** Las ganadas en esta canción. */
  private won = new Set<BadgeId>()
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
  /** Dónde descansan los pies, como en Throw. */
  floor = -0.86
  /** Y la de su coronilla. */
  headLine = 0.46
  private stuck = { time: 0, from: 0 }
  private remindIn = 0

  /** aspect = ancho / alto del cuadro, para que las manchas sean redondas. */
  constructor(private aspect = 1.2, private cfg: RulesConfig = RULES, private rnd: () => number = Math.random) { super() }

  /** Parte cubierta de verdad, 0–1. */
  get covered(): number { let n = 0; for (const c of this.cells) n += c; return n / this.cells.length }

  /** Lo que se pide en este reto. */
  private get rule() { return this.cfg.challenge[this.challenge] }

  /** Esa parte pinta en este cuadro. */
  active(brush: Brush): boolean { return CHALLENGES[this.challenge].parts.includes(brush) }

  start(): void { this.next() }

  update(dt: number): void {
    if (this.done || dt <= 0) return
    this.clock += dt
    if (this.clock - (this.marks.at(-1)?.t ?? -1) >= 0.5) this.marks.push({ t: this.clock, covered: this.covered })
    const now = this.covered
    if (now >= this.rule.full) {
      if ((this.remindIn -= dt) <= 0) { this.remindIn = this.cfg.remindEvery; this.emit('full', undefined) }
      return
    }
    this.stuck.time += dt
    if (this.stuck.time < this.cfg.stuckAfter) return
    if (now - this.stuck.from < this.cfg.stuckGain * this.rule.full) this.emit('stuck', undefined)
    this.stuck = { time: 0, from: now }
  }

  /** onBeat = el gesto cayó en el golpe de la música. */
  throw(t: Throw, onBeat = false): void {
    if (this.done || !this.active(t.brush)) return
    const p = this.place(t.brush, t)
    if (t.from) this.paths[t.brush] = { points: [this.place(t.brush, t.from)], t: this.clock, size: this.cfg.tip }
    const path = this.paths[t.brush]
    // Sin principio no hay trazo: se apoya el pincel, sin dejar un punto suelto.
    if (!path || this.clock - path.t > this.cfg.strokeGap) { this.paths[t.brush] = { points: [p], t: this.clock, size: this.cfg.tip }; return }
    const want = 1 + (this.cfg.strong - 1) * (t.power ?? 0)
    const size = path.size + (want - path.size) * 0.3
    this.paths[t.brush] = { points: [...path.points, p].slice(-2), t: this.clock, size }
    this.paint({ brush: t.brush, ...p, radius: this.cfg.radius * this.rule.size * size * (onBeat ? this.cfg.onBeat : 1), trail: path.points, dry: t.power ?? 0, onBeat })
  }

  /** Dónde cae una esponja en el cuadro (0–1). El personaje la lleva ahí mismo. */
  place(brush: Brush, q: { x: number; up: number }): Spot {
    if (this.active(brush) && (this.challenge === 'hip' || this.challenge === 'feet')) {
      const { side, up } = this.cfg.reach[this.challenge]
      const rest = this.challenge === 'feet' ? this.floor : 0
      q = { x: q.x * side, up: rest + (q.up - rest) * (q.up > rest ? up : 1) }
    }
    const height = brush === 'hip' ? this.hipLine : brush === 'head' ? this.headLine : 0.5
    return { x: clamp(0.5 + q.x / 2), y: clamp(height - q.up / 2) }
  }

  /** Hizo un gesto de insignia: solo cuenta el de este cuadro, y una vez. Devuelve si la ganó. */
  trick(t: Trick): boolean {
    if (this.done || this.earned || t.kind !== this.goal) return false
    this.earned = true
    this.won.add(t.kind)
    this.emit('badge', t.kind)
    return true
  }

  private get badge(): BadgeId | null { return this.earned ? this.goal : null }

  /** Dio una vuelta entera: guarda este cuadro y empieza otro. Devuelve si cambió. */
  turn(): boolean {
    if (this.done) return false
    if (this.covered < this.rule.keepFrom) { this.emit('soon', undefined); return false }
    this.emit('completed', { number: this.number, badge: this.badge })
    this.next()
    return true
  }

  /** late = segundos desde que la música paró de verdad: lo que cayó después no era bailar. */
  finish(late = 0): void {
    if (this.done) return
    this.done = true
    const meant = late > 0 ? (this.marks.findLast((m) => m.t <= this.clock - late)?.covered ?? 0) : this.covered
    this.emit('finished', { keep: meant >= this.rule.keepFrom || (this.touched && (this.number === 1 || this.earned)), badge: this.badge })
  }

  private next(): void {
    this.number++
    this.challenge = nextChallenge(this.rnd, this.played)
    this.played.push(this.challenge)
    this.goal = nextBadge(this.rnd, this.goal, this.won, CHALLENGES[this.challenge].badges)
    this.earned = false
    this.cells.fill(0)
    this.touched = false
    this.paths = {}
    this.marks = []
    this.stuck = { time: 0, from: 0 }
    this.remindIn = 0
    this.emit('picture', { number: this.number, goal: this.goal, challenge: this.challenge })
    this.emit('fill', 0)
  }

  private paint(dab: Dab): void {
    this.fillCells(dab)
    this.touched = true
    this.emit('dab', dab)
    this.emit('fill', Math.min(1, this.covered / this.rule.full))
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
