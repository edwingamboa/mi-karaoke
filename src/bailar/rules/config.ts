export interface Level {
  /** Grosor de los trazos (radio), como fracción del cuadro. Más fino = más movimientos. */
  radius: number
  /** Hasta dónde hay que llegar para tocar los bordes, en alturas de la persona. */
  reachX: number
  reachUp: number
  /** Parte pintada (0–1) con la que el cuadro se da por lleno. El resto lo completa el personaje. */
  goal: number
  /** Arriba pintan mejor manos y cabeza; abajo, pies y cadera. */
  zones: boolean
}

/** Dificultad y ritmo del juego. Tiempos en segundos. */
export const RULES = {
  /** El último se repite hasta que acaba la canción. */
  levels: [
    { radius: 0.052, reachX: 0.45, reachUp: 1.1, goal: 0.8, zones: false },
    { radius: 0.047, reachX: 0.55, reachUp: 1.15, goal: 0.85, zones: false },
    { radius: 0.042, reachX: 0.6, reachUp: 1.18, goal: 0.85, zones: true },
  ] as Level[],
  /** En los niveles con zonas, lo que pinta la parte del cuerpo que no toca: poco, pero siempre algo. */
  wrongPart: 0.35,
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
