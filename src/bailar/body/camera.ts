import { DETECTION } from './config'
import type { CameraErrorKind } from './types'

export class CameraError extends Error {
  constructor(readonly kind: CameraErrorKind) { super(kind) }
}

/** Cámara frontal. La imagen solo vive en memoria: no se graba ni sale del dispositivo. */
export class Camera {
  private stream: MediaStream | null = null
  private level = 0
  constructor(readonly video: HTMLVideoElement, private onStopped: () => void) {}

  get active(): boolean { return !!this.stream }
  get mediaStream(): MediaStream | null { return this.stream }

  async start(): Promise<void> {
    if (this.stream) return
    if (!window.isSecureContext || !navigator.mediaDevices) throw new CameraError('insecure')
    const size = DETECTION.camera.sizes[this.level]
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
    this.stream = stream
    stream.getVideoTracks()[0].addEventListener('ended', () => { this.stop(); this.onStopped() })
    this.video.srcObject = stream
    this.video.muted = true
    this.video.playsInline = true
    await this.video.play()
  }

  /** Baja un escalón de resolución. Devuelve false si ya no hay más. */
  async reduce(): Promise<boolean> {
    const size = DETECTION.camera.sizes[this.level + 1]
    if (!size || !this.stream) return false
    this.level++
    try {
      await this.stream.getVideoTracks()[0].applyConstraints({ width: { ideal: size.width }, height: { ideal: size.height }, frameRate: { ideal: 30 } })
    } catch { /* si la cámara no lo admite seguimos como estábamos */ }
    return true
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.video.srcObject = null
  }
}
