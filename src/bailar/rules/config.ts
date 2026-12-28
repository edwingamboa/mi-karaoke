/** Cómo se pinta. Tiempos en segundos y medidas en fracciones del cuadro. */
export const RULES = {
  /** Grosor (radio) de la esponja en un gesto normal, y el de las cintas y gotas de los efectos. */
  radius: 0.026,
  ribbon: 0.0155,
  /** Lo lejos que están los bordes: 1 = un gesto estirado llega justo. Menos = las esquinas cuestan menos. */
  reach: 0.84,
  /**
   * Remolinos de cabeza y cadera (swirl.ts). wide = vaivén (de lado a lado) desde el que la cadera pinta hacia los
   * lados; pitch = lo que avanza cada vuelta: menos = más apretado; gap = parada que empieza otro.
   */
  swirl: { wide: 1.05, pitch: { up: 0.055, side: 0.085 }, gap: 3.5, size: 1.15 },
  /** Un trazo que no sigue en este tiempo se da por acabado. */
  strokeGap: 0.7,
  /** Los trazos empiezan finos (esta parte del grosor) y engordan poco a poco, como al apoyar una esponja. */
  tip: 0.6,
  /** Un gesto amplio y con toda la fuerza pinta así de grueso; entre él y el normal, según la fuerza. */
  strong: 1.4,
  /**
   * Figuras de los movimientos (figures.ts): grosor, lo que tardan en dibujarse y descanso entre una y otra.
   * Repetir la misma descansa más (restSame): variar pinta más.
   */
  figure: { size: 1.3, time: 0.8, rest: 1.5, restSame: 4 },
  /** Descanso de cada truco antes de repetirse, y entre dos distintos. Así aplaudir sin parar no lo tapa todo. */
  trick: { rest: { splash: 0.9, burst: 1.5, wings: 3, clap: 1.1, statue: 4 }, any: 0.4 },
  /** Un gesto que cae en el golpe de la música pinta así de grueso. Fuera del golpe, lo normal: nunca resta. */
  onBeat: 1.35,
  /** Con esta parte pintada el cuadro está lleno: se invita a dar la vuelta, y otra vez cada tanto. Nunca cambia solo. */
  full: 0.78,
  remindEvery: 25,
  /** Sin pintar casi nada nuevo en este tiempo, se le da una idea. */
  stuckAfter: 7,
  stuckGain: 0.04,
  /** Con menos que esto, una vuelta no cambia de cuadro, y al acabar la canción no se guarda (salvo que sea el único). */
  keepFrom: 0.2,
}
export type RulesConfig = typeof RULES
