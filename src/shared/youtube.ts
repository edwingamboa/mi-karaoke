/** Solo lo que usamos de la YouTube IFrame Player API. */
export interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(s: number, allowSeekAhead: boolean): void
  cueVideoById(id: string): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  setVolume(v: number): void
}
interface YTNamespace {
  Player: new (el: HTMLElement | string, opts: {
    videoId?: string
    width?: string
    height?: string
    playerVars?: Record<string, string | number>
    events?: { onReady?: () => void; onError?: (e: { data: number }) => void; onStateChange?: (e: { data: number }) => void }
  }) => YTPlayer
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

/** Saca el id de un enlace de YouTube (vale con texto alrededor, como al compartir) o de un id suelto. */
export function videoId(text: string | null | undefined): string | null {
  const s = (text ?? '').trim()
  if (/^[\w-]{11}$/.test(s)) return s
  const m = s.match(/(?:\/\/|\s|^|\.)(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/)
  return m ? m[1] : null
}

let api: Promise<YTNamespace> | null = null

/** Carga la API una sola vez. Si falla (sin conexión) se puede volver a intentar. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  return (api ??= new Promise<YTNamespace>((ok, fail) => {
    if (window.YT?.Player) return ok(window.YT)
    const tag = document.createElement('script')
    const failed = () => { api = null; tag.remove(); fail(new Error('offline')) }
    const timer = setTimeout(failed, 12000)
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); ok(window.YT!) }
    tag.onerror = () => { clearTimeout(timer); failed() }
    tag.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(tag)
  }))
}
