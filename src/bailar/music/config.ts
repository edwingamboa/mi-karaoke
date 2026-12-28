/** Escucha por micrófono. Tiempos en segundos, niveles en decibelios. */
export const HEARING = {
  /** Tempo buscado. El máximo evita además que la luz lata a más de 2,5 veces por segundo. */
  bpm: { min: 70, max: 150, usual: 108 },
  /** Memoria del ritmo: más larga = más estable; más corta = sigue antes un cambio de canción. */
  window: 7,
  /** Claridad (0–1) para fiarse del ritmo, y para dejar de fiarse. */
  trust: { on: 0.3, off: 0.18 },
  /** Fuerza mínima de los golpes: un sonido sostenido no tiene ritmo que seguir. */
  punch: 0.06,
  /** Por debajo de esto no hay música que valga. */
  floor: -56,
  /** Tanto más bajo que la música que sonaba es silencio. */
  drop: 14,
  /** Si la canción tenía ritmo y ya no se oye, basta con que haya bajado esto (salas ruidosas). */
  dropNoBeat: 6,
  /** Sin el reconocedor (aún cargando o no disponible): sonido seguido para empezar y silencio para acabar. */
  startAfter: 1,
  endAfter: 8,
  /**
   * Con el reconocedor de música. Medido con 26 canciones reales, voces, risas, aplausos y ruidos de casa: lo que
   * no es música no pasa de 0,11, y dentro de una canción nunca pasan más de 6 s sin reconocerla.
   */
  music: {
    /** Cada cuánto escucha, y cuánto sonido cada vez. */
    every: 0.5,
    span: 0.98,
    /** De 0 a 1: desde aquí es música… */
    sure: 0.1,
    /** …y para darla por empezada hace falta esto en 2 de las 3 últimas escuchas. */
    start: 0.15,
    /** Acaba tras este tiempo sin música, aunque haya voces o ruido… */
    endAfter: 7,
    /** …o antes, si además todo quedó en silencio. */
    endAfterSilence: 4,
    /** Si no contesta en este tiempo, se sigue sin él. */
    staleAfter: 4,
  },
  /** Lo que tarda el sonido en llegar del altavoz al código. */
  micDelay: 0.05,
  /** Lo que tarda un gesto en verse por la cámara. */
  bodyDelay: 0.12,
  /** Margen a cada lado del golpe para que un gesto cuente como "a tiempo". */
  onBeat: 0.1,
}
