import { paintPattern, shade, type Style } from './outfit'

/** Prenda: la forma principal lleva color y patrón; los detalles, un tono liso o un color fijo. */
interface Garment { shape: string; details?: { d: string; tone: number | string }[] }

/** Lo que va en la cabeza, en las coordenadas de los dibujos de cabeza (cráneo de 22 a 218, desde y = 36). */
export const HEAD_BOX = { x: 0, y: -70, w: 240, h: 270 }
export const HEADWEAR = {
  cap: {
    shape: 'M46 74C48 22 84-2 122-2s72 26 74 76Q120 46 46 74z',
    details: [{ d: 'M112 54Q186 46 236 78q6 16-14 14Q168 68 108 76z', tone: -0.3 }, { d: 'M112-4a10 8 0 1 0 20 0 10 8 0 1 0-20 0z', tone: 0.5 }],
  },
  mohawk: { shape: 'M82 48L66 4l26 14-2-50 28 34 10-58 16 56 30-36-8 50 28-10-22 42Q120 28 82 48z' },
  headband: {
    shape: 'M28 88Q46 34 120 32t92 56l-8 14Q186 58 120 56T36 102z',
    details: [{ d: 'M206 84l32-10-8 18 8 14-30-6zM204 92l22 26-18-2-6 14-8-32z', tone: -0.25 }],
  },
  bow: {
    shape: 'M120 24C96-14 62-16 64 22c-2 40 34 36 56 6 22 30 58 34 56-6 2-38-32-36-56 2z',
    details: [{ d: 'M106 24a14 15 0 1 0 28 0 14 15 0 1 0-28 0z', tone: 0.45 }],
  },
  propeller: {
    shape: 'M86 52Q86 4 120 4t34 48Q120 36 86 52z',
    details: [{ d: 'M116 6v-20h8V6z', tone: '#c9cbe0' }, { d: 'M120-14C104-34 68-30 66-18s34 16 54 4zM120-14c16-20 52-16 54-4s-34 16-54 4z', tone: 0.35 }],
  },
  ribbons: { // en la punta de las trenzas, y una diadema fina
    shape: 'M42 72Q70 26 120 26t78 46l-10 5Q166 40 120 40T52 77zM26 172C10 158 0 162 2 174s14 12 24 2c10 10 22 10 24-2s-8-16-24-2zM214 172c-16-14-26-10-24 2s14 12 24 2c10 10 22 10 24-2s-8-16-24-2z',
  },
} satisfies Record<string, Garment>
export type HeadwearId = keyof typeof HEADWEAR

/** Lo que va en la cadera; la cintura queda arriba, en el centro. */
const BOTTOM_BOX = { x: 0, y: 0, w: 216, h: 102 }
const BOTTOMS = {
  skirt: { shape: 'M52 8q56 12 112 0l43 65q-25 41-50 5-25 37-49 0-25 37-50 0-25 36-49-5z' },
  shorts: { shape: 'M54 6q54 12 108 0l26 82q-34 14-68 4l-12-34-12 34q-34 10-68-4z', details: [{ d: 'M53 6q55 12 110 0l4 15q-59 12-118 0z', tone: -0.3 }] },
  tutu: {
    shape: 'M56 8q52 12 104 0l54 46q-8 34-34 20-16 26-36 6-18 24-36 0-20 24-36 0-20 20-36-6Q10 88 2 54z',
    details: [{ d: 'M56 8q52 12 104 0l28 28q-14 22-32 8-24 20-48 0-24 20-48 0-18 14-32-8z', tone: 0.45 }],
  },
} satisfies Record<string, Garment>
export type BottomId = keyof typeof BOTTOMS

const INK = '#2b1030'
const tone = (t: number | string, color: string) => (typeof t === 'string' ? t : shade(color, t))

function sew(g: CanvasRenderingContext2D, garment: Garment, box: typeof HEAD_BOX, style: Style, unit: number): void {
  const k = g.canvas.width / box.w
  g.clearRect(0, 0, g.canvas.width, g.canvas.height)
  g.save()
  g.scale(k, k)
  g.translate(-box.x, -box.y)
  g.strokeStyle = INK
  g.lineWidth = 5
  g.lineJoin = 'round'
  const shape = new Path2D(garment.shape)
  g.save()
  g.clip(shape)
  g.translate(box.x, box.y)
  paintPattern(g, Math.max(box.w, box.h), style, unit)
  g.restore()
  g.stroke(shape)
  for (const { d, tone: t } of garment.details ?? []) {
    const p = new Path2D(d)
    g.fillStyle = tone(t, style.color)
    g.fill(p)
    g.stroke(p)
  }
  g.restore()
}
export const sewHeadwear = (g: CanvasRenderingContext2D, id: HeadwearId, style: Style): void => sew(g, HEADWEAR[id], HEAD_BOX, style, 34)
export const sewBottom = (g: CanvasRenderingContext2D, id: BottomId, style: Style): void => sew(g, BOTTOMS[id], BOTTOM_BOX, style, 36)

/** Puños y tobilleras. */
export function sewCuff(g: CanvasRenderingContext2D, style: Style): void {
  const s = g.canvas.width
  g.clearRect(0, 0, s, s)
  const shape = new Path2D()
  shape.arc(s / 2, s / 2, s / 2 - 5, 0, 7)
  g.save()
  g.clip(shape)
  paintPattern(g, s, style, 27)
  g.restore()
  g.strokeStyle = INK
  g.lineWidth = 5
  g.stroke(shape)
}

/** La prenda de la cabeza en SVG, para la pantalla de elegir. */
export function headwearSvg(id: HeadwearId, color: string): string {
  const g: Garment = HEADWEAR[id]
  const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`
  return `<svg viewBox="${HEAD_BOX.x} ${HEAD_BOX.y} ${HEAD_BOX.w} ${HEAD_BOX.h}" aria-hidden="true">${path(g.shape, color)}${(g.details ?? []).map((p) => path(p.d, tone(p.tone, color))).join('')}</svg>`
}
