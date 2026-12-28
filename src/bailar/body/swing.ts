/** Vaivén: algo que va y viene varias veces seguidas, con ganas. Sirve para olas, arriba y abajo, y cadera. */
export class SwingDetector {
  private top = 0
  private bottom = 0
  private dir = 0
  private turnedAt = -Infinity
  private count = 0
  private fresh = true

  constructor(private cfg: { size: number; times: number; maxGapMs: number }) {}

  reset(): void { this.fresh = true; this.count = this.dir = 0; this.turnedAt = -Infinity }

  /** Va y viene ahora mismo. */
  active(t: number): boolean { return t - this.turnedAt <= this.cfg.maxGapMs }

  /** Devuelve true cada `times` idas o vueltas seguidas de al menos `size`. */
  update(t: number, v: number): boolean {
    if (this.fresh) { this.fresh = false; this.top = this.bottom = v; return false }
    this.top = Math.max(this.top, v)
    this.bottom = Math.min(this.bottom, v)
    const dir = v - this.bottom >= this.cfg.size && this.dir <= 0 ? 1 : this.top - v >= this.cfg.size && this.dir >= 0 ? -1 : 0
    if (!dir) { // sin cambio de sentido: el extremo sigue a la parte del cuerpo
      if (this.dir > 0) this.bottom = Math.max(this.bottom, this.top - this.cfg.size)
      if (this.dir < 0) this.top = Math.min(this.top, this.bottom + this.cfg.size)
      return false
    }
    this.count = t - this.turnedAt <= this.cfg.maxGapMs ? this.count + 1 : 1
    this.turnedAt = t
    this.dir = dir
    this.top = this.bottom = v
    if (this.count < this.cfg.times) return false
    this.count = 0
    return true
  }
}
