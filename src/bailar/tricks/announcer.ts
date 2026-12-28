import type { TrickId } from './catalog'

/** first = la primera vez que le sale: la tarjeta dura más y la voz dice su nombre. */
export interface Notice { id: TrickId; first: boolean; ms: number }

export const FIRST_MS = 3600
const AGAIN_MS = 1700
/** El mismo truco no se vuelve a anunciar hasta pasado este tiempo. */
const REST_MS = 9000
/** Lo que se respeta como mínimo de cada tarjeta antes de poner otra encima. */
const HOLD_MS = 1500

/** Decide qué trucos se anuncian mientras se baila, para que se vean sin agobiar. Lógica pura. */
export class Announcer {
  private last = new Map<TrickId, number>()
  private now: { until: number; from: number; first: boolean } | null = null

  constructor(private known: Set<TrickId>, private onLearn: (all: TrickId[]) => void = () => {}) {}

  /** t en milisegundos. canTalk = la voz está libre; si no, la primera vez queda para la próxima. */
  happened(id: TrickId, t: number, canTalk = true): Notice | null {
    const fresh = !this.known.has(id)
    if (this.now && t < this.now.until && (this.now.first ? true : t - this.now.from < HOLD_MS && !fresh)) return null
    if (!fresh && t - (this.last.get(id) ?? -Infinity) < REST_MS) return null
    const first = fresh && canTalk
    if (first) { this.known.add(id); this.onLearn([...this.known]) }
    this.last.set(id, t)
    const ms = fresh ? FIRST_MS : AGAIN_MS
    this.now = { from: t, until: t + ms, first }
    return { id, first, ms }
  }

  /** Lo siguiente que conviene enseñar cuando se queda sin ideas: lo que aún no le ha salido. */
  idea(all: readonly TrickId[], turn: number): TrickId {
    const left = all.filter((id) => !this.known.has(id))
    const from = left.length ? left : all
    return from[turn % from.length]
  }
}
