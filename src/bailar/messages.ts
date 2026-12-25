import type { CameraErrorKind, FrameHint } from './body/types'
import type { MusicErrorKind } from './music/types'

/** Textos para el adulto: qué pasa y qué hacer. */
export const CAMERA_MESSAGES: Record<CameraErrorKind, string> = {
  denied: 'La cámara no tiene permiso. Toca el icono junto a la dirección de la página, abre Permisos, activa Cámara y vuelve a intentarlo.',
  missing: 'No encuentro ninguna cámara en este dispositivo.',
  busy: 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.',
  insecure: 'La cámara solo funciona si la página se abre con https://.',
  stopped: 'La cámara se ha apagado. Toca para encenderla otra vez.',
  model: 'No se ha podido cargar la detección del cuerpo. Revisa la conexión y vuelve a intentarlo.',
}

export const HINT_MESSAGES: Record<FrameHint, string> = {
  nobody: 'Ponte delante de la cámara',
  stepBack: 'Da pasitos hacia atrás',
  moveLeft: 'Muévete hacia la flecha',
  moveRight: 'Muévete hacia la flecha',
}

export const MUSIC_MESSAGES: Record<MusicErrorKind, string> = {
  invalid: 'Ese enlace no es de un video de YouTube. Copia el enlace desde el botón Compartir de YouTube.',
  missing: 'Este video no existe o es privado. Elige otro.',
  notEmbeddable: 'El dueño de este video no deja verlo fuera de YouTube. Prueba con otra versión de la canción.',
  offline: 'No hay conexión a internet. Conéctate y vuelve a intentarlo.',
  unknown: 'Este video no se puede reproducir ahora. Prueba con otro.',
}
