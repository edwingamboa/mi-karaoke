import type { DetectionConfig } from './config'

/** Qué hacer: nudge = reanudar el video; camera / detector = volver a abrirlos; fail… = ya no hay más que intentar. */
export type Rescue = 'nudge' | 'camera' | 'detector' | 'failCamera' | 'failDetector'

/**
 * Vigila que sigan llegando imágenes y respuestas del detector. En iPad y iPhone el sistema puede parar
 * el video sin avisar, con la cámara aún encendida; y el detector puede morir a mitad de partida.
 */
export class Watchdog {
  /** No llegan imágenes o respuestas. */
  stalled = false
  private frameAt = 0
  /** Desde cuándo se espera una respuesta del detector; 0 = no se espera. */
  private askedAt = 0
  private cameraTries = 0
  private detectorTries = 0
  private cameraAt = 0
  /** Ya respondió alguna vez. */
  private warm = false
  private loading = false

  constructor(private cfg: DetectionConfig['watchdog']) {}

  start(t: number): void { this.cameraTries = this.detectorTries = 0; this.warm = this.stalled = this.loading = false; this.askedAt = 0; this.grace(t) }
  /** Vuelve a contar desde ahora: al empezar, al volver a la página o tras abrir algo de nuevo. */
  grace(t: number): void { this.frameAt = this.cameraAt = t; if (this.askedAt > 0) this.askedAt = t }
  frame(t: number): void { this.frameAt = t; this.cameraTries = 0 }
  asked(t: number): void { this.askedAt ||= t }
  answered(): void { this.askedAt = 0; this.detectorTries = 0; this.warm = true }
  detectorDied(): void { this.loading = false; this.askedAt = -Infinity }
  detectorLoading(t: number): void { this.warm = false; this.loading = true; this.askedAt = t }
  detectorBack(): void { this.loading = false; this.askedAt = 0 }

  check(t: number): Rescue | null {
    const { cfg } = this
    const dark = t - this.frameAt
    const mute = this.askedAt ? t - this.askedAt : 0
    // El primer resultado tarda mucho más: el dispositivo prepara el detector.
    const late = mute > (this.warm ? cfg.detectorMs : cfg.firstDetectorMs)
    this.stalled = dark > cfg.nudgeMs || late || this.loading
    if (dark > cfg.nudgeMs) {
      if (t - this.cameraAt < cfg.reopenMs || dark < cfg.reopenMs) return 'nudge'
      this.cameraAt = t
      return ++this.cameraTries > cfg.tries ? 'failCamera' : 'camera'
    }
    if (late) {
      this.askedAt = 0
      return ++this.detectorTries > cfg.tries ? 'failDetector' : 'detector'
    }
    return null
  }
}
