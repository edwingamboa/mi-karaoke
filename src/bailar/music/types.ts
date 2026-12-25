export type MusicErrorKind = 'invalid' | 'missing' | 'notEmbeddable' | 'offline' | 'unknown'

/**
 * playing = la canción avanza de verdad. Un anuncio, una carga o una pausa son "waiting".
 */
export type MusicState = 'idle' | 'waiting' | 'playing' | 'ended'

export interface MusicEvents {
  state: MusicState
  /** Segundos de canción; varias veces por segundo mientras suena. */
  time: number
  error: MusicErrorKind
}
