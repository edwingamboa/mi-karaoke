import type { Movement } from '../body/types'

/** Ritmo del juego y puntos. Tiempos en segundos. */
export const RULES = {
  /** Baile libre para calentar antes del primer reto. */
  warmup: 8,
  challengeMax: 14,
  freeBetween: 5,
  rest: 8,
  /** No se empieza un reto si queda menos de esto. */
  minForChallenge: 9,
  goals: { armsUp: 3, jump: 3, squat: 3 } satisfies Record<Movement, number>,
  /** Se repite en bucle: alterna intensidad y descanso. */
  program: ['armsUp', 'jump', 'rest', 'squat', 'armsUp', 'rest', 'jump', 'squat', 'rest'] as (Movement | 'rest')[],
  /** Energía (0–100) × segundos que valen una estrella: con energía 50, una cada 7 s. */
  energyPerStar: 350,
  /** Por debajo no suma: evita estrellas por estar quieta. */
  minEnergy: 10,
  starsPerChallenge: 3,
  /** Jugar siempre tiene premio. */
  minStars: 1,
}
export type RulesConfig = typeof RULES
