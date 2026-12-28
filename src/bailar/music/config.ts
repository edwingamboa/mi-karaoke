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
  /** Sonido seguido para dar la música por empezada, y silencio para darla por acabada. */
  startAfter: 1,
  endAfter: 8,
  /** Lo que tarda el sonido en llegar del altavoz al código. */
  micDelay: 0.05,
  /** Lo que tarda un gesto en verse por la cámara. */
  bodyDelay: 0.12,
  /** Margen a cada lado del golpe para que un gesto cuente como "a tiempo". */
  onBeat: 0.1,
}
