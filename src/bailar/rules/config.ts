/** Cómo se pinta. Tiempos en segundos y medidas en fracciones del cuadro. */
export const RULES = {
  /** Grosor (radio) del trazo de un gesto normal. */
  radius: 0.0155,
  /** Lo lejos que están los bordes: 1 = un gesto estirado llega justo. Menos = las esquinas cuestan menos. */
  reach: 0.84,
  /**
   * Remolinos de cabeza y cadera (swirl.ts). wide = vaivén (de lado a lado) desde el que la cadera pinta hacia los
   * lados; pitch = lo que avanza cada vuelta: menos = más apretado; gap = parada que empieza otro.
   */
  swirl: { wide: 1.05, pitch: { up: 0.055, side: 0.085 }, gap: 3.5, size: 1.15 },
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
  /** Con esta parte pintada el cuadro está lleno: se invita a dar la vuelta, y otra vez cada tanto. Nunca cambia solo. */
  full: 0.7,
  remindEvery: 25,
  /** Sin pintar casi nada nuevo en este tiempo, se le da una idea. */
  stuckAfter: 7,
  stuckGain: 0.04,
  /** Con menos que esto, una vuelta no cambia de cuadro, y al acabar la canción no se guarda (salvo que sea el único). */
  keepFrom: 0.2,
}
export type RulesConfig = typeof RULES
