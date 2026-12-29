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
  /**
   * Insignia de ritmo: tantos vaivenes seguidos de una parte, durante al menos `minSeconds`, cayendo juntos en el compás
   * (`together`: 1 = clavados, 0 = repartidos). Una pausa de más de `maxGap` golpes empieza la cuenta de nuevo.
   */
  groove: { accents: 12, minSeconds: 5, together: 0.78, maxGap: 2.6 },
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
    all: { size: 1, full: 0.52, keepFrom: 0.08 },
    hands: { size: 1.15, full: 0.45, keepFrom: 0.06 },
    feet: { size: 1.7, full: 0.16, keepFrom: 0.03 },
    hipHands: { size: 1.4, full: 0.52, keepFrom: 0.08 },
    hipFeet: { size: 1.8, full: 0.22, keepFrom: 0.04 },
  },
}
export type RulesConfig = typeof RULES
