import { Emitter } from '../../shared/events'
import { loadYouTubeApi, type YTPlayer } from '../../shared/youtube'
import { MusicClock } from './clock'
import type { MusicErrorKind, MusicEvents, MusicState, Source } from './types'

const YT_ERRORS: Record<number, MusicErrorKind> = { 2: 'invalid', 100: 'missing', 101: 'notEmbeddable', 150: 'notEmbeddable' }
const VOLUME = 100
const DUCKED = 35

/** Módulo music: reproductor de YouTube → estado y tiempo. El reproductor siempre queda a la vista. */
export class Music extends Emitter<MusicEvents> implements Source {
  private clock = new MusicClock()
  private player: YTPlayer | null = null
  private songId = ''
  /** Se pidió sonar antes de que el reproductor estuviera listo. */
  private wanted = false
  private timer = 0
  private loading: Promise<void> | null = null

  constructor(private host: HTMLElement) { super() }

  get state(): MusicState { return this.clock.state }
  get time(): number { return this.clock.time }

  /** Segundos que dura la canción; 0 si aún no se sabe. */
  get duration(): number { return this.player?.getDuration() || 0 }

  /** Prepara la canción sin que suene. */
  async cue(id: string): Promise<void> {
    this.songId = id
    this.clock.reset()
    if (!navigator.onLine) { this.emit('error', 'offline'); return }
    try {
      if (this.player) { this.player.cueVideoById(id); return }
      await (this.loading ??= this.create())
      if (this.songId !== id) this.player!.cueVideoById(this.songId)
      if (this.wanted) this.playFromStart()
    } catch { this.loading = null; this.emit('error', 'offline') }
  }

  private async create(): Promise<void> {
    const first = this.songId
    const YT = await loadYouTubeApi()
    const el = document.createElement('div')
    this.host.replaceChildren(el)
    await new Promise<void>((ok) => {
      const player = new YT.Player(el, {
        videoId: first, width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, fs: 0, hl: 'es', origin: location.origin },
        events: {
          onReady: () => { this.player = player; ok() },
          onError: (e) => this.emit('error', navigator.onLine ? (YT_ERRORS[e.data] ?? 'unknown') : 'offline'),
        },
      })
    })
    this.timer = window.setInterval(() => this.poll(), 200)
  }

  private poll(): void {
    if (!this.player) return
    const before = this.clock.state
    const state = this.clock.update(performance.now(), this.player.getPlayerState(), this.player.getCurrentTime() || 0)
    if (state !== before) this.emit('state', state)
    if (state === 'playing') this.emit('time', this.clock.time)
  }

  /** Desde el principio: vale para empezar y para repetir. */
  playFromStart(): void {
    this.wanted = !this.player
    if (!this.player) return
    if (this.clock.time > 0) this.player.seekTo(0, true)
    this.player.setVolume(VOLUME)
    this.player.playVideo()
  }
  resume(): void { this.player?.playVideo() }
  pause(): void { this.wanted = false; this.player?.pauseVideo() }
  /** Baja la música mientras habla la voz. */
  duck(on: boolean): void { this.player?.setVolume(on ? DUCKED : VOLUME) }
  destroy(): void { clearInterval(this.timer) }
}
export { HereMusic } from './here'
export { MicError, RoomMusic } from './room'
export type * from './types'
