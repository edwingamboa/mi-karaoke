import type { RigPose } from '../figure'

/** Punto del cuerpo en coordenadas de la imagen SIN espejo (0–1) y su confianza. */
export interface Point { x: number; y: number; v: number }

export interface PoseFrame {
  /** Milisegundos, siempre creciente. */
  t: number
  /** Ancho / alto de la imagen. */
  aspect: number
  /** 33 puntos de MediaPipe, o null si no hay nadie. */
  points: Point[] | null
  /** Hacia dónde mira el pecho, en radianes: 0 = a la cámara. */
  turn?: number
}

/** Índices de MediaPipe Pose. "L"/"R" son la izquierda y derecha de la persona. */
export const P = {
  nose: 0,
  shoulderL: 11, shoulderR: 12,
  elbowL: 13, elbowR: 14,
  wristL: 15, wristR: 16,
  hipL: 23, hipR: 24,
  kneeL: 25, kneeR: 26,
  ankleL: 27, ankleR: 28,
} as const

/**
 * wave = olas: un brazo sube mientras el otro baja. pump = los dos arriba y abajo. spin = vuelta entera, ya de frente otra vez.
 * left/right = paso o inclinación hacia ese lado de la PANTALLA (en espejo).
 */
export type Movement = 'armsUp' | 'jump' | 'squat' | 'spin' | 'left' | 'right' | 'wave' | 'pump'

/** Partes del cuerpo que pintan. L/R son lados de la PANTALLA (en espejo). */
export type Brush = 'handL' | 'handR' | 'footL' | 'footR' | 'head' | 'hip'
/** Punto de un trazo: 0,0 = centro del cuadro; ±1 = los bordes; x hacia la derecha de la pantalla. */
export interface Throw {
  brush: Brush; x: number; up: number
  /** Empieza un trazo nuevo, desde aquí. Sin esto, sigue el que había. */
  from?: { x: number; up: number }
  /** Lo amplio y fuerte que fue: 0 = normal, 1 = con toda. */
  power?: number
}
/** Dónde está una esponja (como en Throw) y si está apoyada. */
export interface Sponge { x: number; up: number; down: boolean }

/** splash = caer de un salto. burst = subir tras agacharse. wings = cruzar los brazos y abrirlos. clap = palmada. statue = pose quieta. */
export type TrickKind = 'splash' | 'burst' | 'wings' | 'clap' | 'statue'
export interface Trick {
  kind: TrickKind
  /** 0–1: lo alto del salto, lo cargado que estaba… */
  power: number
  /** Dónde está el cuerpo: 0 = centro del cuadro, ±1 = los bordes. */
  x: number
  /** Estatua: puntos del cuerpo por su índice, en alturas; 0,0 = entre los pies, bajo la cadera; en espejo. */
  shape?: Record<number, { x: number; up: number }>
}

/** Partes con vaivén: cadera a los lados, rebote del cuerpo, cada mano, las manos entre sí y los pies. */
export type AccentPart = 'hip' | 'bounce' | 'handL' | 'handR' | 'clap' | 'step'
/** Un vaivén cambió de sentido en el instante t (el de la imagen, en ms); way = de qué lado. */
export interface Accent { part: AccentPart; way: 1 | -1; t: number }

/** Qué hacer para volver al encuadre. left/right son lados de la PANTALLA (en espejo). */
export type FrameHint = 'nobody' | 'stepBack' | 'moveLeft' | 'moveRight'

/** Referencia de la persona de pie. x ya multiplicada por aspect; todo en altos de imagen. */
export interface Baseline {
  height: number
  hipX: number
  hipY: number
  shoulderY: number
  noseY: number
  ankleY: number
  legRatio: number
}

/** Medidas en alturas respecto a la referencia; positivas hacia arriba. */
export interface Measures {
  hipRise: number
  shoulderRise: number
  noseRise: number
  /** El tobillo que menos sube. */
  ankleRise: number
  hipSpeed: number
  /** La muñeca más baja respecto a la nariz. */
  wristsAboveNose: number
  /** Grados girados en la vuelta en curso. */
  turned: number
  /** Lo que se ha ido a un lado (+ derecha, − izquierda). */
  sideways: number
}

export type CameraErrorKind = 'denied' | 'missing' | 'busy' | 'insecure' | 'stopped' | 'model'

export interface BodyStats { detectionFps: number; latencyMs: number; delegate: string; width: number; height: number }

export interface BodyEvents {
  /** Postura del personaje. Mientras se vea a alguien. */
  pose: RigPose
  frame: { frame: PoseFrame; baseline: Baseline | null; measures: Measures | null; energy: number }
  calibration: { progress: number; hint: FrameHint | null }
  calibrated: Baseline
  movement: Movement
  throw: Throw
  /** Todas, en cada imagen. null = no se ve, o es una mano que cuelga. */
  sponges: Record<Brush, Sponge | null>
  trick: Trick
  accent: Accent
  /** power 0–1: lo cargado que está ese truco (agachada o quieta); 0 = nada. Solo al cambiar. */
  charge: { kind: TrickKind; power: number }
  /** Va por la mitad de una vuelta. */
  turning: void
  presence: { visible: boolean; hint: FrameHint | null }
  stats: BodyStats
  /** La cámara o el detector se pararon y se están recuperando (true), o ya volvieron (false). */
  stalled: boolean
  /** La cámara se abrió de nuevo: hay otro stream. */
  reopened: void
  error: CameraErrorKind
}
