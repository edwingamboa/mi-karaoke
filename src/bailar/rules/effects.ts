import type { Brush, Trick, TrickKind } from '../body/types'
import { P } from '../body/types'
import type { Figure, Spot } from './figures'

/** Todo lo que se puede descubrir bailando. La lista con dibujos y nombres está en `tricks/catalog.ts`. */
export type EffectId = TrickKind | Exclude<Figure, 'left' | 'right'> | 'side' | 'tornado' | 'top' | 'spring'

/** ribbon = cinta. drop = gota. solid = tramo ancho que se funde con los de al lado (la estatua). rim = su contorno, que va antes. */
export type EffectLook = 'ribbon' | 'drop' | 'solid' | 'rim'
/** Un trazo del efecto: sus puntos salen, por igual, entre `from` y `from + time` (segundos). size = parte del grosor de la cinta. */
export interface EffectLine { brush: Brush; look: EffectLook; points: Spot[]; size: (k: number) => number; from: number; time: number }

export interface Canvas {
  /** Ancho / alto. */
  aspect: number
  rnd: () => number
  /** Lo pintado que está ya ese sitio, para buscar uno libre. */
  busy: (p: Spot) => number
}

const TAU = Math.PI * 2
const ALL: Brush[] = ['handL', 'footR', 'head', 'handR', 'footL', 'hip']
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const line = (steps: number, at: (k: number) => Spot): Spot[] => Array.from({ length: steps + 1 }, (_, i) => at(i / steps))
/** De los sitios propuestos, el menos pintado. */
const freest = (c: Canvas, spots: Spot[], near: (p: Spot) => Spot[]): Spot => {
  const score = (p: Spot) => { const all = near(p); return all.reduce((n, q) => n + c.busy(q), 0) / all.length }
  return spots.map((p) => ({ p, n: score(p) })).reduce((a, b) => (b.n < a.n ? b : a)).p
}

/** Distancias redondas en un cuadro que no es cuadrado: 1 = la raíz de su área. */
const from = (c: Canvas, o: Spot) => (dx: number, dy: number): Spot => ({ x: o.x + dx / Math.sqrt(c.aspect), y: o.y + dy * Math.sqrt(c.aspect) })

export const EFFECTS: Record<TrickKind, (t: Trick, x: number, c: Canvas) => EffectLine[]> = {
  /** Caer: la pintura del suelo salta a los lados. Más alto el salto, más lejos llega. */
  splash: (t, x, c) => {
    const go = from(c, { x: clamp(x + (c.rnd() - 0.5) * 0.24, 0.15, 0.85), y: 0.93 })
    const reach = 0.3 + 0.24 * t.power
    const n = 9
    const colors: Brush[] = ['footL', 'footR', 'hip']
    return Array.from({ length: n }, (_, i): EffectLine[] => {
      const a = Math.PI * (1.04 + (0.92 * (i + 0.2 + 0.6 * c.rnd())) / n)
      const r = reach * (0.65 + 0.5 * c.rnd())
      const jet = (k: number) => go(r * k * Math.cos(a) * 1.25, r * k * Math.sin(a) + r * 0.3 * k * k)
      const brush = colors[i % 3]
      return [
        { brush, look: 'ribbon', points: line(6, jet), size: (k) => 2.4 - 1.7 * k, from: 0, time: 0.3 },
        { brush, look: 'drop', points: [jet(1.16)], size: () => 1.5 + 1.3 * c.rnd(), from: 0.32, time: 0 },
        { brush, look: 'drop', points: [jet(1.45)], size: () => 0.8 + 0.6 * c.rnd(), from: 0.38, time: 0 },
      ]
    }).flat()
  },
  /** Subir tras agacharse: un volcán de todos los colores. Más carga, más alto. */
  burst: (t, x, c) => {
    const o = { x: clamp(x, 0.3, 0.7), y: 0.97 }
    const high = 0.55 + 0.3 * t.power
    return ALL.map((brush, i): EffectLine[] => {
      const lean = (i - 2.5) / 2.5 + (c.rnd() - 0.5) * 0.2
      const top = high * (1 - 0.22 * Math.abs(lean)) * (0.88 + 0.2 * c.rnd())
      const jet = (k: number) => ({ x: o.x + lean * (0.06 * k + 0.36 * k * k), y: o.y - top * Math.sin(k * Math.PI * 0.62) })
      return [
        { brush, look: 'ribbon', points: line(14, jet), size: (k) => 2.3 - 1.2 * k, from: 0.02 * i, time: 0.6 },
        ...[1.07, 1.17, 1.28].map((k, j): EffectLine => ({ brush, look: 'drop', points: [jet(k)], size: () => 2.3 - 0.6 * j, from: 0.64 + 0.07 * j, time: 0 })),
      ]
    }).flat()
  },
  /** Abrir los brazos: alas de mariposa detrás del personaje, iguales a los dos lados. */
  wings: (_t, _x, c) => {
    const go = from(c, { x: 0.5, y: 0.5 })
    const k0 = Math.min(1, c.aspect) ** 0.5 * (0.94 + 0.1 * c.rnd())
    /** Hoja que sale del centro y vuelve, entre dos ángulos. */
    const leaf = (side: number, a0: number, a1: number, size: number) => (k: number) => {
      const a = a0 + (a1 - a0) * k
      const r = k0 * size * Math.sin(Math.PI * k) ** 0.55
      return go(side * r * Math.cos(a), r * Math.sin(a))
    }
    return [-1, 1].flatMap((side): EffectLine[] => {
      const wing = (brush: Brush, a0: number, a1: number, size: number, wait: number, thick: number): EffectLine => ({ brush, look: 'ribbon', points: line(22, leaf(side, a0, a1, size)), size: () => thick, from: wait, time: 0.65 })
      const dot = (brush: Brush, a: number, r: number, size: number): EffectLine => ({ brush, look: 'drop', points: [go(side * k0 * r * Math.cos(a), k0 * r * Math.sin(a))], size: () => size, from: 0.7, time: 0 })
      return [
        wing('handR', -1.35, -0.02, 0.56, 0, 1.9), wing('head', -1.2, -0.16, 0.43, 0.1, 1.5),
        wing('footR', 0.02, 1.2, 0.42, 0.15, 1.9), wing('hip', 0.17, 1.04, 0.31, 0.25, 1.5),
        dot('handL', -0.68, 0.33, 3), dot('footL', 0.6, 0.23, 2.4),
      ]
    })
  },
  /** Palmada: un cohete sube desde las manos y se abre arriba, poco a poco. */
  clap: (_t, x, c) => {
    const r = 0.13 + 0.05 * c.rnd()
    const spots = Array.from({ length: 7 }, () => ({ x: 0.12 + 0.76 * c.rnd(), y: 0.14 + 0.26 * c.rnd() }))
    const p = freest(c, spots, (q) => { const go = from(c, q); return Array.from({ length: 8 }, (_, i) => go(r * 0.7 * Math.cos((i / 8) * TAU), r * 0.7 * Math.sin((i / 8) * TAU))) })
    const go = from(c, p)
    const [a, b] = c.rnd() < 0.5 ? (['handL', 'head'] as const) : (['handR', 'footL'] as const)
    const n = 10
    const bend = (c.rnd() - 0.5) * 0.12
    return [
      { brush: a, look: 'ribbon', points: line(8, (k) => ({ x: x + (p.x - x) * k + bend * Math.sin(k * Math.PI), y: 0.52 + (p.y - 0.52) * k })), size: (k) => 0.5 + 0.4 * k, from: 0, time: 0.25 },
      { brush: b, look: 'drop', points: [p], size: () => 2, from: 0.27, time: 0 },
      ...Array.from({ length: n }, (_, i): EffectLine[] => {
        const ang = (i / n) * TAU
        const far = r * (i % 2 ? 0.74 : 1)
        const ray = (k: number) => go(far * k * Math.cos(ang), far * k * Math.sin(ang))
        const brush = i % 2 ? b : a
        return [
          { brush, look: 'ribbon', points: line(4, (k) => ray(0.3 + 0.55 * k)), size: () => 0.95, from: 0.28, time: 0.3 },
          { brush, look: 'drop', points: [ray(1.06)], size: () => 1.35, from: 0.6, time: 0 },
        ]
      }).flat(),
    ]
  },
  /** Estatua: su propia figura, con la pose que tenía, a un lado del personaje. */
  statue: (t, _x, c) => {
    const s = t.shape
    if (!s) return []
    const tall = 0.52 * Math.min(1, c.aspect) * Math.min(1.25, 1 / Math.max(1, ...Object.values(s).map((v) => v.up)))
    const put = (feet: Spot) => (v: { x: number; up: number }): Spot => ({ x: feet.x + (v.x * tall) / c.aspect, y: feet.y - v.up * tall })
    const sides = Object.values(s).map((v) => (v.x * tall) / c.aspect)
    const [left, right] = [0.05 - Math.min(...sides), 0.95 - Math.max(...sides)] // que quepa entera
    const spots = [0.2, 0.8, 0.27, 0.73].flatMap((x) => [0.92, 0.74].map((y) => ({ x: clamp(x, left, right), y })))
    const at = put(freest(c, spots, (q) => Object.values(s).map(put(q))))
    const mid = (a: number, b: number, k = 0.5) => ({ x: s[a].x + (s[b].x - s[a].x) * k, up: s[a].up + (s[b].up - s[a].up) * k })
    const unit = tall / Math.sqrt(c.aspect) / 0.0155 // grosor de un cuerpo entero, en cintas
    const limb = (brush: Brush, wait: number, thick: number, ...v: { x: number; up: number }[]): EffectLine => ({
      brush, look: 'solid', points: v.slice(1).flatMap((q, i) => line(5, (k) => at({ x: v[i].x + (q.x - v[i].x) * k, up: v[i].up + (q.up - v[i].up) * k })).slice(i ? 1 : 0)), size: () => thick * unit, from: wait, time: 0.4,
    })
    const [neck, hips] = [mid(P.shoulderL, P.shoulderR), mid(P.hipL, P.hipR)]
    const body: EffectLine[] = [
      limb('footL', 0, 0.052, s[P.hipL], s[P.kneeL], s[P.ankleL]), limb('footR', 0, 0.052, s[P.hipR], s[P.kneeR], s[P.ankleR]),
      limb('handL', 0.25, 0.042, s[P.shoulderL], s[P.elbowL], s[P.wristL]), limb('handR', 0.25, 0.042, s[P.shoulderR], s[P.elbowR], s[P.wristR]),
      limb('hip', 0.15, 0.095, hips, { x: neck.x, up: neck.up - 0.05 }),
      { brush: 'head', look: 'solid', points: [at({ x: s[P.nose].x, up: s[P.nose].up + 0.02 })], size: () => 0.1 * unit, from: 0.5, time: 0 },
    ]
    // Primero todo el contorno y luego el cuerpo encima: así se distingue aunque el cuadro esté lleno.
    return [...body.map((l): EffectLine => ({ ...l, look: 'rim', size: (k) => l.size(k) + 0.03 * unit, from: 0, time: 0.2 })), ...body.map((l) => ({ ...l, from: l.from + 0.45 }))]
  },
}
