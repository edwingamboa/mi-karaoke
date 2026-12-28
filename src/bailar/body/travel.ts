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

/** Paso o inclinación a un lado: los hombros se van hacia allá deprisa. Vale también al volver. */
export class SideDetector {
  private lo = 0
  private hi = 0
  private last: { t: number; x: number } | null = null
  private quietUntil = 0
  private armedAt = 0

  constructor(private cfg: DetectionConfig['side']) {}

  reset(): void { this.last = null }

  /** x = posición de los hombros en alturas, hacia la derecha de la PANTALLA. */
  update(t: number, x: number): 'left' | 'right' | null {
    const { last, cfg } = this
    this.last = { t, x }
    if (last && Math.abs(x - last.x) > cfg.maxJump) this.quietUntil = t + cfg.jumpQuietMs // error del detector
    if (!last || t < this.quietUntil) { this.lo = this.hi = x; return null }
    // Los extremos persiguen a la persona: moverse despacio no cuenta.
    const k = 1 - Math.exp(-(t - last.t) / cfg.forgetMs)
    this.lo = Math.min(x, this.lo + (x - this.lo) * k)
    this.hi = Math.max(x, this.hi + (x - this.hi) * k)
    const side = x - this.lo >= cfg.distance ? 'right' : this.hi - x >= cfg.distance ? 'left' : null
    if (!side || t < this.armedAt) return null
    this.lo = this.hi = x
    this.armedAt = t + cfg.refractoryMs
    return side
  }
}
