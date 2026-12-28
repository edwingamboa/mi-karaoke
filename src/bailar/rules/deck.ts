import type { EffectId } from './effects'

/** Uno de cada grupo por cuadro: así no toca repetir siempre el mismo gesto. */
export const DECK: readonly (readonly EffectId[])[] = [
  ['wings', 'clap', 'wave', 'pump', 'armsUp'], // brazos
  ['splash', 'burst', 'statue'], // cuerpo entero
  ['tornado', 'top', 'spring', 'side'], // cabeza, cadera o pasos
]
const HIP: readonly EffectId[] = ['top', 'spring']
/** La cadera es un solo truco con dos dibujos, según lo amplio del meneo. */
export const sameTrick = (a: EffectId, b: EffectId): boolean => a === b || (HIP.includes(a) && HIP.includes(b))

/** Los trucos del próximo cuadro, distintos de los del anterior. */
export function deal(rnd: () => number, last: readonly EffectId[] = []): EffectId[] {
  return DECK.map((group) => {
    const left = group.filter((id) => !last.some((l) => sameTrick(l, id)))
    return left[Math.min(left.length - 1, Math.floor(rnd() * left.length))]
  })
}
