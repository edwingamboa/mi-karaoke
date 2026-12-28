import type { MusicState, Source } from './types'

/** Experimental: solo Safari. */
interface WithSession { audioSession?: { type: string } }

/**
 * La música suena en este mismo aparato, desde otra app. No se escucha: en iPad, abrir el micrófono pausa las
 * demás apps. Por eso no hay ritmo ni se sabe cuándo acaba: se termina con el botón.
 */
export class HereMusic implements Source {
  readonly time = 0
  readonly duration = 0
  state: MusicState = 'idle'

  /** Los sonidos del juego se mezclan con los de otras apps en vez de callarlas. */
  mix(on: boolean): void {
    const session = (navigator as WithSession).audioSession
    try { if (session) session.type = on ? 'ambient' : 'auto' } catch { /* se queda como estaba */ }
  }

  playFromStart(): void { this.state = 'playing' }
  resume(): void { this.state = 'playing' }
  /** Para el juego; la música sigue, no se manda desde aquí. */
  pause(): void { if (this.state === 'playing') this.state = 'waiting' }
  duck(): void { /* no hay a quién bajarle el volumen */ }
}
