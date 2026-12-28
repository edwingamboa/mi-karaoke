import { Emitter } from '../../shared/events'
import { Hearing } from './hearing'
import type { MicErrorKind, MusicState, RoomEvents, Source } from './types'

export class MicError extends Error {
  constructor(readonly kind: MicErrorKind) { super(kind) }
}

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

  /** Ya suena música. */
  get hears(): boolean { return !!this.hearing?.loud }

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
    ctx.createMediaStreamSource(stream).connect(this.analyser)
    this.hearing = new Hearing(ctx.sampleRate)
    this.readAt = ctx.currentTime
    this.rest()
    this.raf = requestAnimationFrame(this.poll)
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
    hearing.push(buffer.subarray(Math.max(0, buffer.length - fresh)), performance.now() < this.deafUntil)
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
    this.stream = this.ctx = this.analyser = this.hearing = null
    this.buffer = new Float32Array(0)
    this.state = 'idle'
  }
}
