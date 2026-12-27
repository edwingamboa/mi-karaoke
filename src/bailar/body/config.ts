/**
 * TODOS los umbrales de detección. Es el único archivo que hay que tocar para ajustar.
 *
 * Las distancias van en "alturas" (h): 1 h = distancia nariz–tobillos de la persona,
 * medida al calibrar. Así da igual si es niña o adulto, o si está más cerca o más lejos.
 * Los tiempos van en milisegundos y las velocidades en alturas por segundo.
 *
 * Para ver los valores en vivo: bailar/depurar.html
 */
export const DETECTION = {
  camera: {
    /** De mayor a menor; se baja un escalón si el dispositivo no llega. */
    sizes: [
      { width: 640, height: 480 },
      { width: 480, height: 360 },
      { width: 320, height: 240 },
    ],
    maxDetectionsPerSecond: 30,
  },
  quality: {
    minDetectionFps: 15,
    minRenderFps: 30,
    /** Tiempo seguido por debajo del mínimo antes de bajar la resolución. */
    sustainMs: 4000,
    /** Espera tras un cambio, para medir de nuevo. */
    cooldownMs: 5000,
  },
  /** Suavizado: más alto = más estable pero con más retraso. */
  smoothing: { tauMs: 45 },
  presence: {
    /** Confianza mínima (0–1) para dar un punto por visible. */
    minVisibility: 0.5,
    /** Margen fuera de la imagen que aún se acepta. */
    edge: 0.02,
    lostAfterMs: 800,
    backAfterMs: 400,
  },
  calibration: {
    durationMs: 3000,
    /** Cadera–tobillo / nariz–tobillo. Por debajo de esto, la persona está sentada o agachada. */
    minLegRatio: 0.42,
    /** Velocidad máxima de la cadera para considerarla quieta. */
    maxHipSpeed: 0.5,
  },
  baseline: {
    /** Si está de pie y tranquila, la referencia se adapta a donde esté ahora. */
    tauMs: 1500,
    maxHipSpeed: 0.12,
    legRatioTolerance: 0.07,
    /** Al volver al encuadre, tiempo de pie necesario para tomar referencia nueva. */
    reanchorMs: 300,
    /** Si vuelve ya bailando no estará quieta: pasado este tiempo vale la media de cuando está erguida. */
    reanchorMaxMs: 1000,
  },
  armsUp: {
    /** Muñecas por encima de la nariz al menos esta distancia. */
    aboveNose: 0.02,
    holdMs: 150,
    /** Se rearma cuando las dos muñecas bajan de los hombros esta distancia. */
    rearmBelowShoulder: 0.0,
  },
  jump: {
    hipRise: 0.045,
    shoulderRise: 0.035,
    /** Los dos tobillos deben despegar: distingue saltar de ponerse de puntillas. */
    ankleRise: 0.025,
    /** Velocidad de subida mínima reciente: distingue saltar de alejarse andando. */
    minUpSpeed: 0.25,
    upSpeedWindowMs: 300,
    /** Para contar otro salto, la cadera debe volver por debajo de esto… */
    rearmRise: 0.02,
    /** …y haber pasado este tiempo. */
    refractoryMs: 450,
  },
  squat: {
    hipDrop: 0.1,
    /** Los peques a veces se doblan en vez de flexionar: también vale bajar la cabeza. */
    noseDrop: 0.25,
    maxAnkleMove: 0.08,
    holdMs: 120,
    rearmDrop: 0.05,
  },
  /** Partes del cuerpo que pintan. */
  brushes: {
    /** Más baja que en presencia: los pies son lo que peor se ve. */
    minVisibility: 0.35,
    /** Cuánto tiene que moverse cada parte para lanzar luz. Más bajo = pinta con menos. */
    step: { handL: 0.13, handR: 0.13, footL: 0.08, footR: 0.08, head: 0.08, hip: 0.07 },
    /** La luz cae un poco más allá del gesto. */
    overshoot: 0.05,
    /** Un cambio mayor entre dos imágenes es un error del detector, no un gesto. */
    maxJump: 0.55,
    /** Tras un error así, espera a que el punto se asiente. */
    jumpQuietMs: 200,
    /** Los movimientos muy lentos (o la deriva) se van olvidando y no pintan. */
    forgetMs: 900,
    centerTauMs: 12000,
  },
  energy: {
    /** Velocidad media que se considera ruido (energía 0). */
    noiseSpeed: 0.12,
    /** Velocidad media que da energía 100. */
    fullSpeed: 0.85,
    /** Tope por punto, para que un salto del detector no dispare la energía. */
    maxPointSpeed: 5,
    attackMs: 250,
    releaseMs: 800,
  },
} as const

export type DetectionConfig = typeof DETECTION
