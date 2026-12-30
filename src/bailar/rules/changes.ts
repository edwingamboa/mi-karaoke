/** Qué cambia al ganar una insignia y al empezar un lienzo nuevo (al dar la vuelta). Se escoge en Ajustes. */
export interface Change { /** Colores y esponjas nuevos. */ colors: boolean; /** Otro reto: qué partes pintan. */ challenge: boolean }
export type Moment = 'badge' | 'canvas'
export type Changes = Record<Moment, Change>

export const DEFAULT_CHANGES: Changes = {
  badge: { colors: true, challenge: false },
  canvas: { colors: false, challenge: true },
}

/** Lo guardado, con lo de siempre donde falte. */
export function readChanges(v: unknown): Changes {
  const saved = (v ?? {}) as Partial<Record<Moment, Partial<Change>>>
  const read = (m: Moment): Change => {
    const d = DEFAULT_CHANGES[m]
    const pick = (k: keyof Change) => (typeof saved[m]?.[k] === 'boolean' ? saved[m]![k]! : d[k])
    return { colors: pick('colors'), challenge: pick('challenge') }
  }
  return { badge: read('badge'), canvas: read('canvas') }
}
