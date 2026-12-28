import { Emitter } from '../../shared/events'
import { Camera, CameraError } from './camera'
import { DETECTION } from './config'
import type { FromWorker, ToWorker } from './pose.worker'
import { QualityGovernor } from './quality'
import { BodyTracker } from './tracker'
import type { BodyEvents, CameraErrorKind, Point } from './types'
import { Watchdog } from './watchdog'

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
  private watchdog = new Watchdog(DETECTION.watchdog)
  private timer = 0
  private stalled = false
  /** Hay una cámara abriéndose de nuevo. */
  private reopening = false
  /** El detector está cargado y puede recibir imágenes. */
  private listening = false
  /** Veces que hubo que arrancar otro detector; desde la segunda, sin gráfica. */
  private deaths = 0
  /** Cadena de imágenes en curso: al reabrir, la anterior deja de contar. */
  private chain = 0

  constructor(video: HTMLVideoElement) {
    super()
    this.camera = new Camera(video, () => { if (this.running) void this.reopen() })
    video.addEventListener('pause', () => { if (this.running && !document.hidden) this.camera.nudge() })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.running) return
      this.watchdog.grace(performance.now())
      this.camera.nudge()
    })
  }

  get stream(): MediaStream | null { return this.camera.mediaStream }

  /** Carga el modelo. Se puede llamar antes de tiempo para que luego vaya rápido. */
  load(): Promise<string> {
    return (this.ready ??= new Promise<string>((ok, fail) => {
      const worker = (this.worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' }))
      let loaded = false
      const fatal = (message: string) => {
        worker.terminate()
        if (this.worker !== worker) return // ya hay otro
        this.worker = this.ready = null
        this.listening = false
        console.error(message)
        if (loaded) this.watchdog.detectorDied()
        else fail(new Error(message))
      }
      worker.onerror = (e) => fatal(e.message)
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (this.worker !== worker) return
        if (data.type === 'ready') { loaded = this.listening = true; ok((this.delegate = data.delegate)) }
        else if (data.type === 'failed') fatal(data.message)
        else this.onPose(data)
      }
      const init: ToWorker = { type: 'init', wasm: asset('mediapipe'), model: asset('models/pose_landmarker_lite.task'), cpu: this.deaths >= 2 }
      worker.postMessage(init)
    }))
  }

  /** Enciende la cámara y empieza a detectar. Lanza CameraError con el motivo. */
  async start(): Promise<void> {
    if (this.running && !this.stalled) return
    if (this.running) this.stop() // se había quedado parada: de cero
    const loading = this.load()
    loading.catch(() => {}) // el fallo se comunica abajo
    await this.camera.start()
    try { await loading } catch (e) { console.error(e); this.camera.stop(); throw new CameraError('model') }
    if (!this.camera.active) return // se apagó mientras cargaba
    this.running = true
    this.busy = false
    this.setStalled(false)
    this.times = []
    this.lastStats = performance.now()
    this.watchdog.start(performance.now())
    this.timer = window.setInterval(() => this.watch(), DETECTION.watchdog.checkMs)
    this.next(++this.chain)
  }

  /** Forma del cuadro (ancho / alto). */
  setCanvas(aspect: number): void { this.tracker.canvas = aspect }

  calibrate(): void { this.tracker.startCalibration() }

  stop(): void {
    this.running = this.reopening = false
    this.chain++
    clearInterval(this.timer)
    this.setStalled(false)
    this.camera.stop()
  }

  private setStalled(on: boolean): void {
    if (on === this.stalled) return
    this.stalled = on
    this.emit('stalled', on)
  }

  private watch(): void {
    if (!this.running || this.reopening || document.hidden) return
    const todo = this.watchdog.check(performance.now())
    this.setStalled(this.watchdog.stalled)
    if (todo === 'nudge') this.camera.nudge()
    else if (todo === 'camera') void this.reopen()
    else if (todo === 'detector') this.restartDetector()
    else if (todo === 'failCamera') this.giveUp('stopped')
    else if (todo === 'failDetector') this.giveUp('model')
  }

  private giveUp(kind: CameraErrorKind): void { this.stop(); this.emit('error', kind) }

  private async reopen(): Promise<void> {
    if (this.reopening) return
    this.reopening = true
    this.setStalled(true)
    const chain = ++this.chain
    try {
      await this.camera.reopen()
      if (chain !== this.chain) return
      this.next(chain)
      this.emit('reopened', undefined)
    } catch (e) {
      if (chain !== this.chain) return
      // Sin permiso no hay más que hacer; si está ocupada, el vigilante lo intenta otra vez.
      if (e instanceof CameraError && e.kind === 'denied') { this.giveUp('denied'); return }
    }
    this.reopening = false
  }

  private restartDetector(): void {
    this.deaths++
    this.worker?.terminate()
    this.worker = this.ready = null
    this.busy = this.listening = false
    this.setStalled(true)
    this.watchdog.detectorLoading(performance.now())
    this.load().then(() => this.watchdog.detectorBack(), () => this.watchdog.detectorDied())
  }

  private next(chain: number): void {
    if (!this.running || chain !== this.chain) return
    this.camera.video.requestVideoFrameCallback(() => void this.grab(chain))
  }

  private async grab(chain: number): Promise<void> {
    if (chain !== this.chain) return
    this.next(chain)
    const t = performance.now()
    this.watchdog.frame(t)
    // Si aún está con el anterior se salta este: mejor perder uno que acumular retraso.
    const { worker } = this
    if (!this.running || this.busy || !worker || !this.listening || t - this.lastSent < 1000 / DETECTION.camera.maxDetectionsPerSecond - 4) return
    this.busy = true
    this.lastSent = t
    this.watchdog.asked(t)
    try {
      const bitmap = await createImageBitmap(this.camera.video, this.camera.bitmapSize)
      if (worker !== this.worker) { bitmap.close(); return }
      worker.postMessage({ type: 'frame', bitmap, t } satisfies ToWorker, [bitmap])
    } catch { if (worker === this.worker) this.busy = false }
  }

  private onPose(m: Extract<FromWorker, { type: 'pose' }>): void {
    this.busy = false
    this.watchdog.answered()
    if (!this.running) return
    let points: Point[] | null = null
    if (m.data) {
      points = []
      for (let i = 0; i < m.data.length; i += 3) points.push({ x: m.data[i], y: m.data[i + 1], v: m.data[i + 2] })
    }
    this.tracker.push({ t: m.t, aspect: m.aspect, points, turn: m.turn })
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
    if (this.governor.shouldReduce(now, detectionFps, this.renderFps)) this.camera.reduce()
  }
}

export { CameraError }
export type * from './types'
