import { BeatTracker } from './beat'
import { HEARING } from './config'

/** Lo que se oye en la sala: si hay música, si se acabó y su pulso. Sin navegador, para poder probarlo. */
export class Hearing {
  readonly beat: BeatTracker
  /** Suena música ahora. */
  loud = false
  /** Se ha oído música desde start(). */
  heard = false
  private level = -100
  /** Nivel habitual de esta música. */
  private usual = -100
  /** Esta música tenía un ritmo claro. */
  private rhythmic = false
  private loudFor = 0
  private quietFor = 0
  /** Sonido oído desde la última escucha del reconocedor, y desde que reconoció música. */
  private judgedFor = Infinity
  private noMusicFor = 0
  private scores: number[] = []

  constructor(private rate: number) { this.beat = new BeatTracker(rate) }

  /** Empieza la partida: lo de antes ya no cuenta para el final. */
  start(): void { this.quietFor = this.noMusicFor = 0; this.heard = this.loud }

  /** El reconocedor contesta: cuánto de música (0–1) tenía el último segundo. */
  judge(score: number): void {
    const { sure, start } = HEARING.music
    this.judgedFor = 0
    this.scores = [...this.scores, score].slice(-3)
    if (score >= sure) this.noMusicFor = 0
    this.loud = this.noMusicFor < 2 && (this.loud || this.scores.filter((s) => s >= start).length >= 2)
    this.hear()
  }

  /** El reconocedor está contestando. */
  private get smart(): boolean { return this.judgedFor < HEARING.music.staleAfter }

  /** Segundos desde la última música. */
  get since(): number { return this.smart ? this.noMusicFor : this.quietFor }

  private hear(): void { if (this.loud && !this.heard) { this.heard = true; this.quietFor = this.noMusicFor = 0 } } // el silencio de antes no cuenta

  push(samples: Float32Array, ignore = false): void {
    if (!samples.length) return
    this.beat.push(samples, ignore)
    if (ignore) return // la voz del juego no es música, pero tampoco silencio
    const dt = samples.length / this.rate
    this.judgedFor += dt
    this.noMusicFor += dt
    let sum = 0
    for (const x of samples) sum += x * x
    const db = 10 * Math.log10(sum / samples.length + 1e-10)
    this.level += (db - this.level) * (1 - Math.exp(-dt / 0.25))
    if (this.beat.confident) this.rhythmic = true
    const drop = this.rhythmic && !this.beat.confident ? HEARING.dropNoBeat : HEARING.drop
    const sounding = this.level > Math.max(HEARING.floor, this.usual - drop)
    if (sounding) {
      this.loudFor += dt
      // Lo habitual es lo de la música, no lo de la gente que habla antes o después.
      if (!this.smart || this.noMusicFor < 1) this.usual = this.usual < -99 ? this.level : this.usual + (this.level - this.usual) * (1 - Math.exp(-dt / (this.level > this.usual ? 3 : 25)))
      // Un grito o un salto no son la canción: solo retrasan el final un poco.
      this.quietFor = Math.max(0, this.quietFor - dt * 2)
    } else {
      this.loudFor = 0
      this.quietFor += dt
    }
    if (this.smart) return
    this.loud = this.loudFor >= HEARING.startAfter
    this.hear()
  }

  get ended(): boolean {
    if (!this.heard) return false
    if (!this.smart) return this.quietFor >= HEARING.endAfter
    const { endAfter, endAfterSilence } = HEARING.music
    return this.noMusicFor >= (this.quietFor >= endAfterSilence ? endAfterSilence : endAfter)
  }

  /** 0–1, siempre suave: máximo en cada golpe. Sin ritmo claro, sigue el volumen. */
  get pulse(): number {
    if (this.quietFor > 1 || (this.smart && !this.loud)) return 0
    const { beat } = this
    if (beat.confident) return (0.5 + 0.5 * Math.cos((beat.offset(beat.time + HEARING.micDelay) / beat.period) * 2 * Math.PI)) ** 2
    return this.loud ? Math.max(0, Math.min(1, 0.3 + (this.level - this.usual) / 12)) : 0
  }

  /** Dónde del compás cayó algo de hace `ago` segundos. null = no hay un ritmo claro. */
  beatAgo(ago: number): { phase: number; period: number } | null {
    const { beat } = this
    if (this.quietFor >= 1 || (this.smart && !this.loud) || !beat.confident) return null
    return { phase: beat.offset(beat.time - ago) / beat.period, period: beat.period }
  }

  /** Un gesto que la cámara acaba de ver, ¿cayó en el golpe? */
  get onBeat(): boolean {
    const { beat } = this
    return this.quietFor < 1 && beat.confident && Math.abs(beat.offset(beat.time + HEARING.micDelay - HEARING.bodyDelay)) <= HEARING.onBeat
  }
}
