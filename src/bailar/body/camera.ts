import { DETECTION } from './config'
import type { CameraErrorKind } from './types'

export class CameraError extends Error {
  constructor(readonly kind: CameraErrorKind) { super(kind) }
}

/** Cámara frontal. La imagen solo vive en memoria: no se graba ni sale del dispositivo. */
export class Camera {
  private stream: MediaStream | null = null
  private level = 0
  /** Cada apertura; stop() o una nueva anulan la anterior. */
  private turn = 0
  constructor(readonly video: HTMLVideoElement, private onStopped: () => void) {}

  get active(): boolean { return !!this.stream }
  get mediaStream(): MediaStream | null { return this.stream }

  async start(): Promise<void> {
    if (this.stream) return
    const turn = ++this.turn
    if (!window.isSecureContext || !navigator.mediaDevices) throw new CameraError('insecure')
    const size = DETECTION.camera.sizes[0]
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: size.width }, height: { ideal: size.height }, frameRate: { ideal: 30 } },
      })
    } catch (e) {
      const name = (e as DOMException).name
      throw new CameraError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'busy')
    }
    if (turn !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return } // se apagó mientras preguntaba
    this.stream = stream
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (this.stream === stream) this.onStopped() })
    this.video.srcObject = stream
    this.video.muted = true
    this.video.playsInline = true
    await this.video.play()
  }

  /**
   * Baja un escalón la imagen que recibe el detector. La cámara no se toca: cambiarle la
   * resolución en marcha puede congelarla en iPad.
   */
  reduce(): void { this.level = Math.min(this.level + 1, DETECTION.camera.sizes.length - 1) }

  get bitmapSize(): ImageBitmapOptions {
    const { videoWidth: w, videoHeight: h } = this.video
    const k = DETECTION.camera.sizes[this.level].height / Math.min(w, h)
    return k < 1 ? { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k) } : {}
  }

  /** Safari pausa el video por su cuenta (otro sonido, otra app…): se reanuda. */
  nudge(): void { if (this.stream) this.video.play().catch(() => {}) }

  /** Cierra y abre la cámara: es lo único que la revive cuando se queda congelada. */
  async reopen(): Promise<void> { this.stop(); await this.start() }

  stop(): void {
    this.turn++
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.video.srcObject = null
  }
}
