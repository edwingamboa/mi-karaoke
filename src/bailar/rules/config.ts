import type { Movement } from '../body/types'

/** Ritmo del juego y puntos. Tiempos en segundos. */
export const RULES = {
  /** Baile libre para calentar antes del primer reto. */
  warmup: 5,
  challengeMax: 14,
  freeBetween: 3,
  rest: 6,
  /** Últimos segundos: fiesta final, la energía vale más. Siempre se acaba en lo más alto. */
  finale: 11,
  /** Un reto tardío acorta la fiesta, pero nunca por debajo de esto. */
  minFinale: 4,
  finaleBoost: 2,
  /** Tiempo mínimo entre el comienzo de un reto y la fiesta final. */
  minForChallenge: 6,
  goals: { armsUp: 3, jump: 3, squat: 3 } satisfies Record<Movement, number>,
  /** Cada partida usa el siguiente, para que repetir no sea igual. Alternan intensidad y descanso. */
  programs: [
    ['armsUp', 'jump', 'rest', 'squat', 'armsUp', 'rest', 'jump', 'squat', 'rest'],
    ['squat', 'armsUp', 'rest', 'jump', 'squat', 'rest', 'armsUp', 'jump', 'rest'],
    ['jump', 'squat', 'rest', 'armsUp', 'jump', 'rest', 'squat', 'armsUp', 'rest'],
  ] as (Movement | 'rest')[][],
  /** Energía (0–100) × segundos que valen una estrella: con energía 50, una cada 7 s. */
  energyPerStar: 350,
  /** Por debajo no suma: evita estrellas por estar quieta. */
  minEnergy: 10,
  starsPerChallenge: 3,
  /** Intentarlo también cuenta: reto empezado pero sin terminar. */
  starsForTrying: 1,
  /** Jugar siempre tiene premio. */
  minStars: 1,
}
export type RulesConfig = typeof RULES
