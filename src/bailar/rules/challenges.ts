import type { Brush } from '../body/types'

/** Reto de un cuadro: qué partes pintan. Las demás se apagan. */
export type ChallengeId = 'all' | 'hands' | 'feet' | 'hip'
export const CHALLENGES: Record<ChallengeId, readonly Brush[]> = {
  all: ['handL', 'handR', 'footL', 'footR', 'hip', 'head'],
  hands: ['handL', 'handR'],
  feet: ['footL', 'footR'],
  hip: ['hip'],
}
export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[]

/** Al azar, pero salen todos antes de repetir, y nunca dos veces seguidas el mismo. El primero es con todo el cuerpo. */
export function nextChallenge(rnd: () => number, played: readonly ChallengeId[]): ChallengeId {
  if (!played.length) return 'all'
  const round = played.slice(played.length - (played.length % CHALLENGE_IDS.length))
  const left = CHALLENGE_IDS.filter((id) => !round.includes(id) && id !== played.at(-1))
  return left[Math.min(left.length - 1, Math.floor(rnd() * left.length))]
}
