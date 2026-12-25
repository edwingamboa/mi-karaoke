import { Emitter } from '../../shared/events'
import { Camera, CameraError } from './camera'
import { DETECTION } from './config'
import type { FromWorker, ToWorker } from './pose.worker'
import { QualityGovernor } from './quality'
import { BodyTracker } from './tracker'
import type { BodyEvents, Point } from './types'

const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}${path}`, new URL('../', location.href)).href

/** Módulo body: cámara → pose → movimientos y energía. */
export class Body extends Emitter<BodyEvents> {
  /** fps del juego; lo informa quien pinta, para ajustar la calidad. */
  renderFps = 60
  private camera: Camera
  private tracker = new BodyTracker(this)
  private governor = new QualityGovernor(DETECTION.quality)
  private worker: Worker | null = null
  private ready: Promise<string> | null = null
  private delegate = ''
  private busy = false
  private running = false
  private lastSent = 0
  private times: number[] = []
  private lastStats = 0

  constructor(video: HTMLVideoElement) {
    super()
    this.camera = new Camera(video, () => { this.running = false; this.emit('error', 'stopped') })
  }

  get stream(): MediaStream | null { return this.camera.mediaStream }

  /** Carga el modelo. Se puede llamar antes de tiempo para que luego vaya rápido. */
  load(): Promise<string> {
    return (this.ready ??= new Promise<string>((ok, fail) => {
      const worker = (this.worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' }))
      const fatal = (message: string) => { worker.terminate(); this.worker = null; this.ready = null; fail(new Error(message)) }
      worker.onerror = (e) => fatal(e.message)
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'ready') ok((this.delegate = data.delegate))
        else if (data.type === 'failed') fatal(data.message)
        else this.onPose(data)
      }
      const init: ToWorker = { type: 'init', wasm: asset('mediapipe'), model: asset('models/pose_landmarker_lite.task') }
      worker.postMessage(init)
    }))
  }

  /** Enciende la cámara y empieza a detectar. Lanza CameraError con el motivo. */
  async start(): Promise<void> {
    if (this.running) return
    const loading = this.load()
    loading.catch(() => {}) // el fallo se comunica abajo
    await this.camera.start()
    try { await loading } catch (e) { console.error(e); this.camera.stop(); throw new CameraError('model') }
    if (!this.camera.active) return // se apagó mientras cargaba
    this.running = true
    this.busy = false
    this.times = []
    this.lastStats = performance.now()
    this.next()
  }

  calibrate(): void { this.tracker.startCalibration() }

  stop(): void { this.running = false; this.camera.stop() }

  private next(): void {
    if (!this.running) return
    this.camera.video.requestVideoFrameCallback(() => void this.grab())
  }

  private async grab(): Promise<void> {
    this.next()
    const t = performance.now()
    // Si aún está con el anterior se salta este: mejor perder uno que acumular retraso.
    if (!this.running || this.busy || !this.worker || t - this.lastSent < 1000 / DETECTION.camera.maxDetectionsPerSecond - 4) return
    this.busy = true
    this.lastSent = t
    try {
      const bitmap = await createImageBitmap(this.camera.video)
      this.worker.postMessage({ type: 'frame', bitmap, t } satisfies ToWorker, [bitmap])
    } catch { this.busy = false }
  }

  private onPose(m: Extract<FromWorker, { type: 'pose' }>): void {
    this.busy = false
    if (!this.running) return
    let points: Point[] | null = null
    if (m.data) {
      points = []
      for (let i = 0; i < m.data.length; i += 3) points.push({ x: m.data[i], y: m.data[i + 1], v: m.data[i + 2] })
    }
    this.tracker.push({ t: m.t, aspect: m.aspect, points })
    this.measure(m.ms)
  }

  private measure(latencyMs: number): void {
    const now = performance.now()
    this.times.push(now)
    if (now - this.lastStats < 1000) return
    this.lastStats = now
    this.times = this.times.filter((t) => now - t < 2000)
    const span = now - this.times[0]
    const detectionFps = span > 0 ? ((this.times.length - 1) / span) * 1000 : 0
    const { videoWidth: width, videoHeight: height } = this.camera.video
    this.emit('stats', { detectionFps, latencyMs, delegate: this.delegate, width, height })
    if (this.governor.shouldReduce(now, detectionFps, this.renderFps)) void this.camera.reduce()
  }
}

export { CameraError }
export type * from './types'
