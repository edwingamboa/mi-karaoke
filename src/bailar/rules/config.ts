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
  remindEvery: 25,
  /** Sin pintar casi nada nuevo en este tiempo (esta parte de un cuadro lleno), se le da una idea. */
  stuckAfter: 7,
  stuckGain: 0.05,
  /**
   * Por reto, porque con menos partes se pinta menos. size = grosor de la esponja.
   * full = con esta parte pintada el cuadro está lleno: se invita a dar la vuelta, y otra vez cada tanto. Nunca cambia solo.
   * keepFrom = con menos, una vuelta no cambia de cuadro, y al acabar la canción no se guarda (salvo que sea el único).
   */
  challenge: {
    all: { size: 1, full: 0.78, keepFrom: 0.2 },
    hands: { size: 1.15, full: 0.68, keepFrom: 0.1 },
    feet: { size: 1.7, full: 0.24, keepFrom: 0.04 },
    hip: { size: 2.2, full: 0.19, keepFrom: 0.05 },
  },
  /** Cuánto más lejos se llega en los retos de pies y caderita, para que no pinten solo la franja de abajo. El personaje se estira igual. */
  reach: { feet: { side: 1, up: 1.8 }, hip: { side: 1.25, up: 2.4 } },
}
export type RulesConfig = typeof RULES
