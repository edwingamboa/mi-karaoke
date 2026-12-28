import type { Brush } from '../body/types'
import { shuffle } from './outfit'

/** La forma de la esponja con la que pinta cada parte (sponges.ts). */
export const STROKES = ['curve', 'straight', 'zigzag', 'loops', 'stars', 'hearts', 'bubbles'] as const
export type StrokeId = (typeof STROKES)[number]
/** random = cada parte con el suyo, y cambian en cada cuadro. */
export type StrokeChoice = StrokeId | 'random'
export const STROKE_CHOICES: StrokeChoice[] = ['random', ...STROKES]
export const STROKE_NAMES: Record<StrokeChoice, string> = {
  random: 'Esponjas sorpresa', curve: 'Esponja redonda', straight: 'Rayas', zigzag: 'Zigzag', loops: 'Caracoles', stars: 'Estrellas', hearts: 'Corazones', bubbles: 'Burbujas',
}

const BRUSHES: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']
/** La esponja de cada parte en un cuadro. */
export function pickStrokes(choice: StrokeChoice, rnd: () => number = Math.random): Record<Brush, StrokeId> {
  const list = shuffle(STROKES, rnd)
  return Object.fromEntries(BRUSHES.map((b, i) => [b, choice === 'random' ? list[i] : choice])) as Record<Brush, StrokeId>
}

/** Dibujitos para los botones, en un cuadro de 48. */
export function strokeIcon(id: StrokeId): string {
  const line = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
  const three = (d: string) => [[13, 34, 0.8], [35, 32, 0.8], [24, 14, 0.95]].map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="${d}" fill="currentColor"/>`).join('')
  const art: Record<StrokeId, string> = {
    curve: '<path d="M24 6C35 5 43 13 42 24S35 42 24 42 5 35 6 24 13 7 24 6ZM17 15a3 3 0 1 0 .1 0ZM30 13a2 2 0 1 0 .1 0ZM33 27a3.500 3.500 0 1 0 .1 0ZM21 28a2.500 2.500 0 1 0 .1 0Z" fill="currentColor" fill-rule="evenodd"/>',
    straight: line('M7 11H41M7 24H41M7 37H41'),
    zigzag: line('M5 30l6-13 7 14 6-14 7 14 6-14 6 13'),
    loops: line('M24 25C27 21 31 26 27 30S15 31 15 23 24 12 32 15 42 28 36 36 22 43 14 39'),
    stars: three('M0-11L3-4 11-3.500 5 2 7 10 0 6-7 10-5 2-11-3.500-3-4Z'),
    hearts: three('M0 10C-18-2-7-14 0-5 7-14 18-2 0 10Z'),
    bubbles: '<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="17" cy="30" r="10"/><circle cx="34" cy="17" r="7"/><circle cx="36" cy="36" r="4"/></g>',
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${art[id]}</svg>`
}
