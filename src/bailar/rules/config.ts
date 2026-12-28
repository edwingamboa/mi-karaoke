export interface Level {
  /** Grosor (radio) del trazo de un gesto normal, como fracción del cuadro. Más fino = más movimientos. */
  radius: number
  /** Lo lejos que están los bordes: 1 = un gesto rápido y estirado llega justo. Menos = las esquinas cuestan menos. */
  reach: number
  /** Parte pintada (0–1) con la que el cuadro se da por lleno. El resto lo completa el personaje. */
  goal: number
}

/** Dificultad y ritmo del juego. Tiempos en segundos. */
export const RULES = {
  /** El último se repite hasta que acaba la canción. */
  levels: [
    { radius: 0.017, reach: 0.82, goal: 0.8 },
    { radius: 0.0145, reach: 0.85, goal: 0.8 },
    { radius: 0.0125, reach: 0.88, goal: 0.8 },
  ] as Level[],
  /** Un trazo que no sigue en este tiempo se da por acabado. */
  strokeGap: 0.7,
  /** Los trazos empiezan finos (esta parte del grosor) y engordan poco a poco, como al apoyar un pincel. */
  tip: 0.5,
  /** Un gesto amplio y con toda la fuerza pinta así de grueso; entre él y el normal, según la fuerza. */
  strong: 1.8,
  /**
   * Figuras de los movimientos (figures.ts): grosor, lo que tardan en dibujarse y descanso entre una y otra.
   * Repetir la misma descansa más (restSame): variar pinta más.
   */
  figure: { size: 1.3, time: 0.8, rest: 1.5, restSame: 6 },
  /** Un gesto que cae en el golpe de la música pinta así de grueso. Fuera del golpe, lo normal: nunca resta. */
  onBeat: 1.35,
  /** Tiempo para mirar el cuadro terminado antes de empezar otro. */
  show: 4.5,
  /** La pista de dónde falta aparece al llegar a esta parte, o si se atasca. */
  guideFrom: 0.4,
  stuckAfter: 7,
  /** Avanzar menos que esto en `stuckAfter` es atascarse. */
  stuckGain: 0.04,
  /** Al acabar la canción, un cuadro con menos que esto no se guarda (salvo que sea el único). Nunca se rellena. */
  keepFrom: 0.2,
}
export type RulesConfig = typeof RULES
