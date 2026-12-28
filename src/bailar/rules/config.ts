import type { Brush } from '../body/types'

export interface Level {
  /** Grosor (radio) del trazo de un gesto normal, como fracción del cuadro. Más fino = más movimientos. */
  radius: number
  /** Parte pintada (0–1) con la que el cuadro se da por lleno. El resto lo completa el personaje. */
  goal: number
}

/** Dificultad y ritmo del juego. Tiempos en segundos. */
export const RULES = {
  /** El último se repite hasta que acaba la canción. */
  levels: [
    { radius: 0.017, goal: 0.77 },
    { radius: 0.0145, goal: 0.77 },
    { radius: 0.0125, goal: 0.77 },
  ] as Level[],
  /**
   * Cada parte pinta en su zona, para que ninguna tape a otra: arriba, manos a los lados y cabeza en medio;
   * en el centro, la cadera; abajo, los pies. En fracciones del cuadro.
   */
  zones: { left: 0.37, right: 0.63, middle: 0.44, bottom: 0.8 },
  /**
   * Qué parte del gesto llena la zona (de −1 a 1; medido con movimientos reales): los dos primeros son
   * izquierda y derecha, y los otros, abajo y arriba.
   */
  span: {
    handL: [-0.76, 0.12, -0.95, 0.76], handR: [-0.12, 0.76, -0.95, 0.76], head: [-0.6, 0.6, -0.05, 0.75],
    hip: [-0.72, 0.72, -0.35, 0.15], footL: [-0.72, 0.25, -0.85, -0.15], footR: [-0.25, 0.72, -0.85, -0.15],
  } as Record<Brush, [number, number, number, number]>,
  /** La cadera va y viene a la misma altura: cuando una franja está así de llena, pasa a la de encima. */
  hipRow: { step: 0.045, full: 0.7 },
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
  figure: { size: 1.3, time: 0.8, rest: 1.5, restSame: 4 },
  /** Un gesto que cae en el golpe de la música pinta así de grueso. Fuera del golpe, lo normal: nunca resta. */
  onBeat: 1.35,
  /** La pista de dónde falta aparece al llegar a esta parte, o si se atasca. */
  guideFrom: 0.4,
  stuckAfter: 7,
  /** Avanzar menos que esto en `stuckAfter` es atascarse. */
  stuckGain: 0.04,
  /** Al acabar la canción, un cuadro con menos que esto no se guarda (salvo que sea el único). Nunca se rellena. */
  keepFrom: 0.2,
}
export type RulesConfig = typeof RULES
