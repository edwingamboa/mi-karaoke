import type { Brush } from '../body/types'

/** Reto de un cuadro: qué partes pintan. Las demás se apagan. La caderita va siempre acompañada, de manos o de pies. */
export type ChallengeId = 'all' | 'hands' | 'feet' | 'hipHands' | 'hipFeet'
export const CHALLENGES: Record<ChallengeId, readonly Brush[]> = {
  all: ['handL', 'handR', 'footL', 'footR', 'hip', 'head'],
  hands: ['handL', 'handR'],
  feet: ['footL', 'footR'],
  hipHands: ['hip', 'handL', 'handR'],
  hipFeet: ['hip', 'footL', 'footR'],
}
export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[]
/** Los dos de caderita cuentan como el mismo. */
export const kindOf = (id: ChallengeId): string => (id.startsWith('hip') ? 'hip' : id)
const KINDS = [...new Set(CHALLENGE_IDS.map(kindOf))]

/** Al azar, pero salen todos antes de repetir, y nunca dos veces seguidas el mismo. El primero es con todo el cuerpo. */
export function nextChallenge(rnd: () => number, played: readonly ChallengeId[]): ChallengeId {
  if (!played.length) return 'all'
  const pick = <T>(from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(rnd() * from.length))]
  const kinds = played.map(kindOf)
  const round = kinds.slice(kinds.length - (kinds.length % KINDS.length))
  const kind = pick(KINDS.filter((k) => !round.includes(k) && k !== kinds.at(-1)))
  return pick(CHALLENGE_IDS.filter((id) => kindOf(id) === kind))
}
