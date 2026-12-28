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

export type MicErrorKind = 'denied' | 'missing' | 'busy' | 'insecure' | 'stopped'

export interface RoomEvents {
  state: MusicState
  /** 0–1 en cada fotograma: máximo en cada golpe de la música. */
  pulse: number
  /** Lo que entra ahora por el micrófono, en barras de graves a agudos (0–1), y si es música. */
  sound: { bars: readonly number[]; music: boolean }
  error: MicErrorKind
}

/** De dónde sale la música: el reproductor de YouTube o la que suena en la sala. */
export interface Source {
  readonly state: MusicState
  readonly time: number
  /** 0 si no se sabe. */
  readonly duration: number
  playFromStart(): void
  resume(): void
  pause(): void
  /** La voz del juego empieza o acaba de hablar. */
  duck(on: boolean): void
}
