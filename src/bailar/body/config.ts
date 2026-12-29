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
    /** Estatua: ninguna parte se mueve más que `tolerance`, con las dos manos por encima de la cadera (`hand`). */
    statue: { holdMs: 2500, showMs: 1200, tolerance: 0.07, hand: 0.2, newPose: 0.22, minVisibility: 0.4 },
  },
  /** Acentos del baile, para saber si va al ritmo: cuánto hay que volver atrás para contar un cambio de sentido, en alturas. */
  accents: { size: { hip: 0.035, bounce: 0.03, handL: 0.1, handR: 0.1, clap: 0.12, step: 0.05 }, minVisibility: 0.4 },
  /** Las seis esponjas. Medidas del cuadro en mitades: 1 = del centro al borde. */
  /** Cómo copia el personaje a la persona y hasta dónde llegan sus esponjas. Medidas en alturas. */
  figure: {
    /**
     * Lo que hay que llevar la mano desde el centro del cuerpo (side) y desde los hombros (up) para llegar al borde. Más = menos
     * sensible. Un brazo estirado mide unos 0,44 y 0,32: con esto se queda a un 80 %. Si llegara al borde, saldrían marcos.
     */
    arm: { side: 0.55, up: 0.4 },
    /** Lo mismo para los pies: hacia el lado, y lo que hay que subirlos para recorrer medio cuadro. */
    leg: { side: 0.55, up: 0.5 },
    /** Dónde pinta un pie en el suelo, desde el centro. */
    floor: 0.82,
    /** Cuánto mueven las esponjas los pasos a un lado: 1 = igual que estirar el brazo. */
    walk: 0.6,
    /** Lo más que se exagera un paso a un lado en el personaje. */
    maxWalk: 2,
    /** Cuánto se exagera el meneo de la cadera. */
    sway: 2.2,
    /**
     * Esponja de la cadera: sale desde ella hacia donde se mueve. gain = cuánto se aleja por cada altura de meneo (subir y
     * bajar la cadera sin agacharse es más corto que ir a los lados); reach = lo más lejos, en mitades del lado corto del cuadro.
     */
    hip: { gain: { side: 8.5, up: 11 }, reach: 0.62, restTauMs: 9000 },
    /** Pulso: más alto = trazos más lisos, pero con más retraso. slow = casi quieta; fast = a `calmSpeed` o más. */
    tauMs: { slow: 160, fast: 45 },
    calmSpeed: 1,
    speedTauMs: 120,
    /** Un cambio mayor entre dos imágenes es un error del detector. */
    maxJump: 0.55,
    centerTauMs: 40000,
  },
  brushes: {
    /** Más baja que en presencia: los pies son lo que peor se ve. */
    minVisibility: 0.35,
    /** La mano cuelga: por debajo de la cadera (más `up`) y a menos de `side` de su hombro. */
    hang: { up: 0.05, side: 0.15 },
    /** Descansando así este tiempo, la esponja se levanta. */
    restMs: 220,
    /** Se vuelve a apoyar al quedarse este tiempo sin salir de `radius`; o, si no para, al rato de haber salido del descanso. */
    touch: { radius: 0.05, stillMs: 190, afterMs: 700 },
    /**
     * Ir hacia el descanso más deprisa que `speed` puede ser bajar el brazo: se espera, como mucho `holdMs`, antes de
     * pintarlo. A menos de `near` sobre la cadera basta con `nearSpeed`.
     */
    drop: { speed: 0.65, near: 0.24, nearSpeed: 0.2 },
    holdMs: 500,
    /** Cuánto tienen que moverse para apoyarse las demás. Más alto = no pintan sin querer. */
    step: { footL: 0.07, footR: 0.07, head: 0.045, hip: 0.03 },
    minStroke: 0.05,
    /** Velocidad de un gesto fuerte de cada parte (alturas por segundo): ahí la esponja va seca y algo más ancha… */
    strong: { handL: 4, handR: 4, footL: 3, footR: 3, head: 0.7, hip: 1 },
    /** …y por debajo de esta parte de ella, normal. */
    strongFrom: 0.4,
    /** Distancia entre dos puntos de un trazo: menos = curvas más finas. */
    spacing: 0.025,
    /** Parada así de larga, el trazo acaba. */
    liftMs: 250,
    speedTauMs: 120,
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
