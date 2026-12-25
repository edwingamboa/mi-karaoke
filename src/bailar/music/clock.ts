import type { MusicState } from './types'

/** Estados de YouTube: -1 sin empezar, 0 fin, 1 sonando, 2 pausa, 3 cargando, 5 preparado. */
const STALL_MS = 900

/**
 * Decide si la canción avanza de verdad. YouTube no avisa de los anuncios: durante uno el
 * tiempo del video no corre, así que solo se da por "playing" si el tiempo avanza.
 */
export class MusicClock {
  state: MusicState = 'idle'
  time = 0
  private movedAt = -Infinity

  update(now: number, ytState: number, time: number): MusicState {
    // Solo cuenta avanzar poco a poco; al rebobinar para repetir no.
    if (time > this.time && time - this.time < 3) this.movedAt = now
    this.time = time
    if (ytState === 0) this.state = 'ended'
    else if (ytState === 1 && now - this.movedAt < STALL_MS) this.state = 'playing'
    else if (ytState === 5 || (ytState === -1 && time === 0 && this.state === 'idle')) this.state = 'idle'
    else this.state = 'waiting'
    return this.state
  }

  reset(): void { this.state = 'idle'; this.time = 0; this.movedAt = -Infinity }
}
