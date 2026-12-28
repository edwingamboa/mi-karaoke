import { HEARING } from './config'

/** Pasos de análisis por segundo. */
const RATE = 100
/** Peso de graves, medios y agudos. Los medios son sobre todo voces, y los graves apenas llegan a un micrófono pequeño. */
const WEIGHTS = [1, 0.5, 0.4]

/**
 * Saca el pulso de un sonido cualquiera: dónde "golpea" la música (subidas de energía por bandas),
 * cada cuánto se repite y en qué momento cae. Predice los golpes, así no llega tarde a ellos.
 */
export class BeatTracker {
  /** Segundos oídos. */
  time = 0
  /** Segundos entre golpes; 0 si aún no se sabe. */
  period = 0
  /** 0–1: cuánto se repite el patrón. */
  clarity = 0
  /** Lo marcados que están los golpes. */
  punch = 0
  confident = false
  /** Momento de un golpe cualquiera; los demás están a múltiplos de period. */
  private anchor = 0
  private doubts = 0
  private hop: number
  private env = new Float32Array(Math.round(HEARING.window * RATE))
  private filled = 0
  private n = 0
  private sums = [0, 0, 0]
  private mean = [0, 0, 0]
  private past = [[0, 0], [0, 0], [0, 0]]
  private lp = [0, 0, 0]
  private k: [number, number]
  private usual = 0

  constructor(rate: number) {
    this.hop = Math.round(rate / RATE)
    const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate)
    this.k = [pole(180), pole(3500)]
  }

  /** ignore = lo que suena no es la música (la voz del juego): el pulso sigue solo. */
  push(samples: Float32Array, ignore = false): void {
    const [a, b] = this.k
    const { lp, sums } = this
    for (const x of samples) {
      lp[0] += a * (x - lp[0])
      lp[1] += a * (lp[0] - lp[1])
      lp[2] += b * (x - lp[2])
      const mid = lp[2] - lp[1]
      const high = x - lp[2]
      sums[0] += lp[1] * lp[1]; sums[1] += mid * mid; sums[2] += high * high
      if (++this.n === this.hop) this.step(ignore)
    }
  }

  private step(ignore: boolean): void {
    let hit = 0
    for (let i = 0; i < 3; i++) {
      const e = this.sums[i] / this.hop
      this.sums[i] = 0
      if (ignore) continue
      this.mean[i] += (e - this.mean[i]) * (this.filled < RATE ? 0.05 : 0.004)
      const y = Math.log1p((20 * e) / (this.mean[i] + 1e-10))
      hit += WEIGHTS[i] * Math.max(0, y - Math.max(...this.past[i]))
      this.past[i] = [this.past[i][1], y]
    }
    this.n = 0
    if (ignore) hit = this.usual
    else this.usual += (hit - this.usual) * 0.01
    this.env.copyWithin(0, 1)
    this.env[this.env.length - 1] = hit
    this.filled++
    this.time += 1 / RATE
    if (this.filled % (RATE / 2) === 0 && this.filled >= RATE * 3) this.estimate()
  }

  private estimate(): void {
    const len = Math.min(this.filled, this.env.length)
    const raw = this.env.subarray(this.env.length - len)
    // Suavizado: los golpes tocados por personas no caen clavados.
    const x = new Float32Array(len)
    let avg = 0
    for (let i = 0; i < len; i++) {
      for (const [d, w] of [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]]) x[i] += (w * (raw[i + d] ?? 0)) / 9
      avg += x[i] / len
    }
    let power = 1e-9
    for (let i = 0; i < len; i++) { x[i] -= avg; power += (x[i] * x[i]) / len }
    const at = (p: number) => { const i = Math.floor(p); return i < 0 || i + 1 >= len ? 0 : x[i] + (x[i + 1] - x[i]) * (p - i) }
    const same = (lag: number) => {
      const from = Math.ceil(lag)
      if (from > len * 0.75) return 0
      let s = 0
      for (let i = from; i < len; i++) s += x[i] * at(i - lag)
      return s / (len - from) / power
    }

    const { min, max, usual } = HEARING.bpm
    let best = { lag: 0, score: -1 }
    for (let lag = (60 / max) * RATE; lag <= (60 / min) * RATE; lag += 0.25) {
      const likely = Math.exp(-0.5 * (Math.log2((60 * RATE) / lag / usual) / 0.6) ** 2)
      const near = this.period && Math.abs(lag / RATE / this.period - 1) < 0.04 ? 1.15 : 1
      const score = (same(lag) + 0.6 * same(lag * 2) + 0.4 * same(lag * 4)) * likely * near
      if (score > best.score) best = { lag, score }
    }
    const { lag } = best
    this.clarity = Math.max(0, Math.min(1, (same(lag) + same(lag * 2)) / 2))
    this.punch = Math.sqrt(power)
    this.confident = this.punch > HEARING.punch && this.clarity > (this.confident ? HEARING.trust.off : HEARING.trust.on)

    const period = lag / RATE
    const known = this.period > 0
    const phaseScore = (back: number) => { let s = 0; for (let k = 0, p = len - 1 - back; p >= 0; p -= lag, k++) s += at(p) * 0.93 ** k; return s }
    let back = 0
    let top = -Infinity
    for (let b = 0; b < lag; b += 0.5) { const s = phaseScore(b); if (s > top) { top = s; back = b } }
    const beat = this.time - back / RATE
    const off = known ? wrap(beat - this.anchor, period) : 0
    const steady = known && Math.abs(period / this.period - 1) < 0.06 && Math.abs(off) < period * 0.16
    if (steady) { // corrige poco a poco: el rebote no da tirones
      const nearest = beat - off
      this.anchor = nearest + off * 0.4
      this.period += (period - this.period) * 0.4
      this.doubts = 0
    } else if (!known || ++this.doubts >= 2 || !this.confident) {
      this.anchor = beat
      this.period = period
      this.doubts = 0
    }
  }

  /** Segundos hasta el golpe más cercano; negativo si aún no llega. */
  offset(time: number): number { return this.period ? wrap(time - this.anchor, this.period) : Infinity }
}

const wrap = (v: number, period: number) => v - Math.round(v / period) * period
