import { Emitter } from '../../shared/events'
import { HEARING } from './config'
import type { FromEar, ToEar } from './ear.worker'
import { Hearing } from './hearing'
import type { MicErrorKind, MusicState, RoomEvents, Source } from './types'

export class MicError extends Error {
  constructor(readonly kind: MicErrorKind) { super(kind) }
}

const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}${path}`, new URL('../', location.href)).href
/** Barras del ecualizador, de graves a agudos: hercios donde empieza cada una. */
const BARS = [90, 160, 260, 400, 600, 900, 1300, 1900, 2800, 4100, 6000, 9000]

/** La voz del juego nunca dura más; por si el navegador no avisa de que acabó. */
const MAX_DUCK_MS = 7000
/** Eco de la voz en la sala. */
const ECHO_MS = 250

/**
 * La música suena fuera, en un parlante, y se escucha por el micrófono. El sonido se analiza aquí mismo,
 * unas décimas de segundo cada vez: no se graba, guarda ni envía.
 */
export class RoomMusic extends Emitter<RoomEvents> implements Source {
  readonly time = 0
  readonly duration = 0
  state: MusicState = 'idle'
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private hearing: Hearing | null = null
  private buffer = new Float32Array(0)
  /** Aparte y más corto: las barras tienen que seguir el sonido al instante. */
  private meter: AnalyserNode | null = null
  private spectrum = new Uint8Array(0)
  private bars = BARS.slice(1).map(() => 0)
  /** Lo más alto oído hace poco: con música bajita las barras también se mueven. */
  private loudest = 0
  /** Reconoce si lo que suena es música. null = no disponible. */
  private ear: Worker | null = null
  private earReady = false
  private recent = new Float32Array(0)
  private filled = 0
  private askedAt = 0
  private readAt = 0
  private raf = 0
  private wokeAt = 0
  private started = false
  private paused = false
  /** Empezar aunque no se oiga nada: lo pidió con el botón. */
  private forced = false
  private deafUntil = 0
  /** Cada petición de micrófono; una nueva o stop() anula la anterior. */
  private turn = 0

  get onBeat(): boolean { return this.state === 'playing' && !!this.hearing?.onBeat }

  /** Dónde del compás cayó el instante t (de performance.now). null = no hay un ritmo claro. */
  beatAt(t: number): { phase: number; period: number } | null {
    return this.state === 'playing' ? (this.hearing?.beatAgo((performance.now() - t) / 1000) ?? null) : null
  }

  get listening(): boolean { return !!this.stream }

  /** Ya suena música. */
  get hears(): boolean { return !!this.hearing?.loud }

  /** Segundos desde la última música: al acabar una canción se tarda un poco en estar seguro. */
  get sinceMusic(): number { return this.hearing?.heard ? this.hearing.since : 0 }

  /** Pide el micrófono y empieza a escuchar. */
  async listen(): Promise<void> {
    if (this.stream) { this.rest(); return }
    if (!window.isSecureContext || !navigator.mediaDevices) throw new MicError('insecure')
    const turn = ++this.turn
    let stream: MediaStream
    try {
      // Sin los arreglos para llamadas: borran la música.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    } catch (e) {
      const name = (e as DOMException).name
      throw new MicError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'busy')
    }
    if (turn !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return } // salió mientras preguntaba
    this.stream = stream
    stream.getAudioTracks()[0].addEventListener('ended', () => { this.stop(); this.emit('error', 'stopped') })
    const ctx = (this.ctx = new AudioContext())
    void ctx.resume()
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 16384 // unos 0,3 s: aguanta tirones de la pantalla sin perder sonido
    this.buffer = new Float32Array(this.analyser.fftSize)
    this.meter = ctx.createAnalyser()
    this.meter.fftSize = 2048
    this.meter.smoothingTimeConstant = 0.7
    this.meter.minDecibels = -85
    this.meter.maxDecibels = -25
    this.spectrum = new Uint8Array(this.meter.frequencyBinCount)
    const input = ctx.createMediaStreamSource(stream)
    input.connect(this.analyser)
    input.connect(this.meter)
    this.recent = new Float32Array(Math.round(ctx.sampleRate * HEARING.music.span))
    this.filled = 0
    this.openEar()
    this.hearing = new Hearing(ctx.sampleRate)
    this.readAt = ctx.currentTime
    this.rest()
    this.raf = requestAnimationFrame(this.poll)
  }

  /** Si no carga o se cae no pasa nada: se sigue por volumen y ritmo. */
  private openEar(): void {
    const ear = (this.ear = new Worker(new URL('./ear.worker.ts', import.meta.url), { type: 'module' }))
    this.earReady = false
    const drop = () => { ear.terminate(); if (this.ear === ear) { this.ear = null; this.earReady = false } }
    ear.onerror = drop
    ear.addEventListener('message', ({ data }: MessageEvent<FromEar>) => {
      if (this.ear !== ear) return
      if (data !== 'ready') this.hearing?.judge(data)
      this.earReady = true
    })
    ear.postMessage({ type: 'init', wasm: asset('mediapipe'), model: asset('models/yamnet.tflite') } satisfies ToEar)
  }

  private ask(fresh: Float32Array, deaf: boolean, now: number): void {
    const { recent } = this
    // Con la voz del juego sonando no se pregunta: se espera a tener un segundo limpio.
    if (deaf) { this.filled = 0; return }
    const n = Math.min(fresh.length, recent.length)
    recent.copyWithin(0, n)
    recent.set(fresh.subarray(fresh.length - n), recent.length - n)
    this.filled += n
    if (!this.ear || !this.earReady || this.filled < recent.length || now - this.askedAt < HEARING.music.every) return
    this.earReady = false
    this.askedAt = now
    const samples = recent.slice()
    this.ear.postMessage({ type: 'sound', samples, rate: this.ctx!.sampleRate } satisfies ToEar, [samples.buffer])
  }

  private measure(music: boolean): void {
    const { meter, spectrum, ctx } = this
    meter!.getByteFrequencyData(spectrum)
    const bin = (hz: number) => Math.min(spectrum.length - 1, Math.round((hz * meter!.fftSize) / ctx!.sampleRate))
    let top = 0
    const raw = this.bars.map((_, i) => {
      let max = 0
      for (let b = bin(BARS[i]); b <= bin(BARS[i + 1]); b++) max = Math.max(max, spectrum[b] / 255)
      top = Math.max(top, max)
      return max
    })
    this.loudest = Math.max(top, 0.35, this.loudest * 0.995)
    this.bars = raw.map((v) => v / this.loudest)
    this.emit('sound', { bars: this.bars, music })
  }

  private rest(): void { this.started = this.paused = this.forced = false; this.set('waiting') }

  private poll = (): void => {
    const { ctx, analyser, hearing, buffer } = this
    if (!ctx || !analyser || !hearing) return
    this.raf = requestAnimationFrame(this.poll)
    if (ctx.state !== 'running' && performance.now() - this.wokeAt > 1000) { this.wokeAt = performance.now(); ctx.resume().catch(() => {}) } // iPad lo interrumpe a veces
    const fresh = Math.round((ctx.currentTime - this.readAt) * ctx.sampleRate)
    this.readAt = ctx.currentTime
    if (fresh <= 0) return
    analyser.getFloatTimeDomainData(buffer)
    const samples = buffer.subarray(Math.max(0, buffer.length - fresh))
    const deaf = performance.now() < this.deafUntil
    hearing.push(samples, deaf)
    this.ask(samples, deaf, ctx.currentTime)
    this.measure(hearing.loud)
    if (this.started && !this.paused) {
      if (hearing.ended) this.set('ended')
      else if (hearing.heard || this.forced) this.set('playing')
    }
    this.emit('pulse', this.paused ? 0 : hearing.pulse)
  }

  private set(state: MusicState): void {
    if (state === this.state) return
    this.state = state
    this.emit('state', state)
  }

  /** Empieza la partida; la música puede estar ya sonando o no. */
  playFromStart(): void { this.rest(); this.hearing?.start(); this.started = true }
  resume(): void { void this.ctx?.resume(); if (this.paused) this.hearing?.start(); this.paused = false; this.forced = true }
  /** Para el juego; la música de fuera sigue, no se manda desde aquí. */
  pause(): void { this.paused = true; if (this.state === 'playing') this.set('waiting') }
  /** Mientras habla la voz del juego, no se hace caso al micrófono. */
  duck(on: boolean): void { this.deafUntil = performance.now() + (on ? MAX_DUCK_MS : ECHO_MS) }

  /** Suelta el micrófono. */
  stop(): void {
    this.turn++
    cancelAnimationFrame(this.raf)
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.ctx?.close()
    this.ear?.terminate()
    this.ear = this.meter = null
    this.earReady = false
    this.askedAt = this.loudest = 0
    this.stream = this.ctx = this.analyser = this.hearing = null
    this.buffer = new Float32Array(0)
    this.state = 'idle'
    this.bars.fill(0)
    this.emit('sound', { bars: this.bars, music: false })
  }
}
