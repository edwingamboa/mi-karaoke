export interface Level {
  /** Grosor de los trazos (radio), como fracción del cuadro. Más fino = más movimientos. */
  radius: number
  /** Lo lejos que están los bordes: 1 = un gesto rápido y estirado llega justo. */
  reach: number
  /** Parte pintada (0–1) con la que el cuadro se da por lleno. El resto lo completa el personaje. */
  goal: number
}

/** Dificultad y ritmo del juego. Tiempos en segundos. */
export const RULES = {
  /** El último se repite hasta que acaba la canción. */
  levels: [
    { radius: 0.043, reach: 1, goal: 0.8 },
    { radius: 0.037, reach: 1.03, goal: 0.85 },
    { radius: 0.033, reach: 1.06, goal: 0.85 },
  ] as Level[],
  /** Dos lanzamientos seguidos de la misma parte se unen en un trazo si pasan menos segundos que esto… */
  strokeGap: 0.7,
  /** …y no están más lejos que esto (fracción del cuadro). */
  strokeJump: 0.45,
  /** Saltar, agacharse o subir los dos brazos lanza manchas más grandes. */
  splash: 1.9,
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
  keepFrom: 0.04,
}
export type RulesConfig = typeof RULES
