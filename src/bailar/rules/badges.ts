import type { TrickKind } from '../body/types'

/** Insignias: se ganan con un gesto hecho a propósito, que no salta al dibujar. No cambian el dibujo. */
export type BadgeId = TrickKind
export const BADGES: readonly BadgeId[] = ['wings', 'clap', 'splash', 'burst', 'statue']

/** La que se puede ganar en el próximo cuadro: distinta de la anterior y, mientras queden, una que falte. */
export function nextBadge(rnd: () => number, last: BadgeId | null, won: ReadonlySet<BadgeId>): BadgeId {
  const others = BADGES.filter((id) => id !== last)
  const missing = others.filter((id) => !won.has(id))
  const from = missing.length ? missing : others
  return from[Math.min(from.length - 1, Math.floor(rnd() * from.length))]
}
