import type { TrickKind } from '../body/types'

/** Insignias: en cada cuadro se puede ganar cada una, una vez, haciendo su gesto; groove, bailando al ritmo (groove.ts). No cambian el dibujo. */
export type BadgeId = TrickKind | 'groove'
export const BADGES: readonly BadgeId[] = ['wings', 'clap', 'splash', 'burst', 'statue', 'groove']
