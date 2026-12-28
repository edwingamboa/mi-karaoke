import type { DetectionConfig } from './config'

/**
 * Vuelta entera. Suma lo que va girando el cuerpo, sin mirar qué es delante y qué es detrás: de espaldas,
 * el detector a veces confunde izquierda y derecha, y así da igual. Ponerse de lado y volver suma cero.
 */
export class SpinDetector {
  /** Lo girado hasta ahora, en grados y con signo. */
  turned = 0
  private last: number | null = null
  private pausedSince = 0
  private lastSpin = -Infinity

  constructor(private cfg: DetectionConfig['spin']) {}

  reset(): void { this.turned = 0; this.last = null }

  /** turn = hacia dónde mira el pecho, en radianes. */
  update(t: number, turn: number | undefined): boolean {
    if (turn === undefined) return false
    const now = (turn * 180) / Math.PI
    if (this.last === null) { this.last = now; this.pausedSince = t; return false }
    const step = now - this.last - 180 * Math.round((now - this.last) / 180) // −90…90
    this.last = now
    if (Math.abs(step) <= this.cfg.maxStep) this.turned += step
    if (Math.abs(step) > this.cfg.stillStep) this.pausedSince = t
    else if (t - this.pausedSince > this.cfg.pauseMs) this.turned = 0
    if (Math.abs(this.turned) < this.cfg.degrees) return false
    this.turned = 0
    if (t - this.lastSpin < this.cfg.restMs) return false
    this.lastSpin = t
    return true
  }
}

/** Paso o inclinación a un lado: hombros y cabeza se van hacia allá deprisa. Vale también al volver. */
export class SideDetector {
  /** Lo que se ha ido a un lado, en alturas: + derecha, − izquierda. */
  moved = 0
  private lo = 0
  private hi = 0
  private last: { t: number; x: number } | null = null
  private quietUntil = 0
  private lastSide: { side: 'left' | 'right'; t: number } | null = null

  constructor(private cfg: DetectionConfig['side']) {}

  reset(): void { this.last = null; this.moved = 0 }

  /** x = posición en alturas, hacia la derecha de la PANTALLA. */
  update(t: number, x: number): 'left' | 'right' | null {
    const { last, cfg } = this
    this.last = { t, x }
    if (last && Math.abs(x - last.x) > cfg.maxJump) this.quietUntil = t + cfg.jumpQuietMs // error del detector
    if (!last || t < this.quietUntil) { this.lo = this.hi = x; this.moved = 0; return null }
    // Los extremos persiguen a la persona: moverse despacio no cuenta.
    const k = 1 - Math.exp(-(t - last.t) / cfg.forgetMs)
    this.lo = Math.min(x, this.lo + (x - this.lo) * k)
    this.hi = Math.max(x, this.hi + (x - this.hi) * k)
    // Mientras siga yendo hacia el mismo lado es el mismo paso, por largo que sea.
    const before = this.lastSide
    if (before && t - before.t < cfg.sameSideMs) { if (before.side === 'right') this.lo = x; else this.hi = x }
    this.moved = x - this.lo > this.hi - x ? x - this.lo : x - this.hi
    const side = x - this.lo >= cfg.distance ? 'right' : this.hi - x >= cfg.distance ? 'left' : null
    if (!side || (before && t - before.t < cfg.refractoryMs)) return null
    this.lo = this.hi = x
    this.lastSide = { side, t }
    return side
  }
}
