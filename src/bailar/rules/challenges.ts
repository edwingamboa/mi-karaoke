import type { Brush } from '../body/types'
import type { BadgeId } from './badges'

/** Reto de un cuadro: qué partes pintan. Las demás se apagan. */
export type ChallengeId = 'all' | 'hands' | 'feet' | 'hip'
interface Challenge { parts: readonly Brush[]; badges: readonly BadgeId[] }

/** badges = insignias que casan con el reto: con los pies no se pide aplaudir. */
export const CHALLENGES: Record<ChallengeId, Challenge> = {
  all: { parts: ['handL', 'handR', 'footL', 'footR', 'hip', 'head'], badges: ['wings', 'clap', 'splash', 'burst', 'statue'] },
  hands: { parts: ['handL', 'handR'], badges: ['wings', 'clap', 'statue'] },
  feet: { parts: ['footL', 'footR'], badges: ['splash', 'burst'] },
  hip: { parts: ['hip'], badges: ['splash', 'burst'] },
}
export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[]

/** Al azar, pero salen todos antes de repetir, y nunca dos veces seguidas el mismo. El primero es con todo el cuerpo. */
export function nextChallenge(rnd: () => number, played: readonly ChallengeId[]): ChallengeId {
  if (!played.length) return 'all'
  const round = played.slice(played.length - (played.length % CHALLENGE_IDS.length))
  const left = CHALLENGE_IDS.filter((id) => !round.includes(id) && id !== played.at(-1))
  return left[Math.min(left.length - 1, Math.floor(rnd() * left.length))]
}
