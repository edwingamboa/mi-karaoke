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
  /** Rescate cuando la cámara o el detector se paran a mitad de partida. */
  watchdog: {
    checkMs: 400,
    /** Sin imágenes este tiempo: se reanuda el video. */
    nudgeMs: 900,
    /** Si no basta, se abre la cámara otra vez, y se espera esto antes de repetir. */
    reopenMs: 2500,
    /** Sin respuesta del detector: se arranca otro. El primero tarda más. */
    detectorMs: 3000,
    firstDetectorMs: 15000,
    /** Intentos seguidos antes de pedir ayuda. */
    tries: 3,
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
  spin: {
    /** Grados para dar la vuelta por hecha. Algo menos de 360: al llegar ya se está frenando. */
    degrees: 290,
    /** Un cambio mayor entre dos imágenes no se sabe hacia qué lado fue: no suma. */
    maxStep: 75,
    /** Si gira menos que esto por imagen durante `pauseMs`, se paró y la cuenta empieza de cero. */
    stillStep: 4,
    pauseMs: 900,
    /** Mirando al frente (a menos de estos grados) durante este tiempo, la cuenta empieza de cero. */
    frontDegrees: 30,
    frontMs: 600,
    /** Girado más que esto ya no se pinta: la vuelta cierra el cuadro, no lo raya. */
    liftDegrees: 70,
    /** La vuelta acaba al quedar este rato de frente, o parada; y si no, como mucho en `waitMs`. */
    settleMs: 220,
    waitMs: 4000,
    /** Entre una vuelta y otra: para no animar a marearse. */
    restMs: 2500,
  },
  /** Pasos e inclinaciones a los lados. */
  side: {
    /** Más bajo = cuenta con menos. */
    distance: 0.085,
    /** Más bajo = hay que moverse más deprisa. */
    forgetMs: 850,
    /** Cuánto pesa la cabeza frente a los hombros: al inclinarse es lo que más se mueve. */
    head: 0.4,
    /** De perfil o girando más que esto (grados), el vaivén del cuerpo no es un paso. */
    maxTurned: 55,
    refractoryMs: 300,
    /** Otro paso hacia el mismo lado cuenta a partir de este tiempo. */
    sameSideMs: 700,
    maxJump: 0.4,
    jumpQuietMs: 300,
  },
  /** Abrir una pierna a un lado: cuánto se va el punto medio de los pies, y cuándo se da por recogida. */
  leg: { distance: 0.1, back: 0.06 },
  /** Vaivenes seguidos: tamaño de cada ida, cuántas idas y vueltas, y pausa máxima entre ellas. */
  wave: { size: 0.32, times: 3, maxGapMs: 1300 },
  pump: { size: 0.24, times: 3, maxGapMs: 1300 },
  /** Trucos: movimientos que hacen un efecto especial (tricks.ts). */
  tricks: {
    /** Un salto así de alto salpica con todo. */
    highJump: 0.17,
    maxAirMs: 1500,
    /** Agachada este tiempo, el estallido es el mayor; pasado `maxChargeMs`, se sentó y no cuenta. */
    chargeMs: 1200,
    maxChargeMs: 8000,
    /** Palmada: las muñecas pasan de estar a más de `open` a menos de `near` en `withinMs`, por encima de la cadera. */
    clap: { open: 0.22, near: 0.1, withinMs: 380, aboveHip: 0.08, waitMs: 200, minVisibility: 0.4 },
    /** Alas: brazos cruzados (una muñeca pasa a la otra `over`) durante `holdMs`, y abiertos `spread` antes de `openMs`. */
    wings: { over: 0.05, holdMs: 120, spread: 0.5, openMs: 1400, minShoulders: 0.1 },
    /** Estatua: ninguna parte se mueve más que `tolerance`, con una mano por encima de la cadera (`hand`) o los pies separados (`feet`). */
    statue: { holdMs: 2000, showMs: 600, tolerance: 0.07, hand: 0.14, feet: 0.4, newPose: 0.22, minVisibility: 0.4 },
  },
  /** Partes del cuerpo que pintan. */
  brushes: {
    /** Más baja que en presencia: los pies son lo que peor se ve. */
    minVisibility: 0.35,
    /** Cuánto tiene que moverse cada parte para empezar un trazo. Más bajo = pinta con menos. */
    step: { handL: 0.1, handR: 0.1, footL: 0.08, footR: 0.08, head: 0.03, hip: 0.024 },
    /** Largo del brazo y de la pierna estirados. Doblados, el pincel queda más cerca del centro. */
    arm: 0.29,
    leg: 0.5,
    /** Velocidad de un gesto fuerte de cada parte (alturas por segundo): ahí el trazo es lo más grueso posible… */
    strong: { handL: 4, handR: 4, footL: 3, footR: 3, head: 0.7, hip: 1 },
    /** …y por debajo de esta parte de ella, el trazo es el normal, fino. */
    strongFrom: 0.4,
    /** Hasta dónde llega un brazo o una pierna estirados: 1 = el borde. */
    far: 0.74,
    /** Una pincelada mide al menos esto: así no quedan puntos sueltos. */
    minStroke: 0.34,
    /** Lo mismo para cabeza y cadera, que hacen remolinos: su vaivén es más corto. */
    minSway: 0.2,
    /** Distancia entre dos puntos de un trazo: menos = curvas más finas. */
    spacing: 0.09,
    /** Parada así de larga, el pincel se levanta. */
    liftMs: 250,
    /** Pulso: más alto = trazos más lisos, pero con más retraso. */
    tipTauMs: 70,
    speedTauMs: 120,
    /** Cuánto se exagera el ángulo de la pierna. */
    legTurn: 1.9,
    /** Cuánto se exagera el vaivén de la cadera y el de la cabeza: más alto = pintan con menos. */
    sway: 9,
    nod: 7,
    /** Cuánto mueven el origen de la luz los pasos a los lados, y saltar o agacharse. */
    walk: 1,
    rise: 2.2,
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
