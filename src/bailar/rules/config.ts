/** Cómo se pinta. Tiempos en segundos y medidas en fracciones del cuadro. */
export const RULES = {
  /** Grosor (radio) de la esponja en un gesto normal. */
  radius: 0.026,
  /** Un trazo que no sigue en este tiempo se da por acabado. */
  strokeGap: 0.7,
  /** Los trazos empiezan finos (esta parte del grosor) y engordan poco a poco, como al apoyar una esponja. */
  tip: 0.8,
  /** Un gesto amplio y con toda la fuerza pinta así de grueso; entre él y el normal, según la fuerza. */
  strong: 1.25,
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
