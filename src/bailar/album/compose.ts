import type { BadgeId } from '../rules/badges'
import { medal } from '../tricks/catalog'
import type { Picture } from './store'

/** Qué lleva la foto además del dibujo. */
export interface Extras { medals: boolean; pose: boolean }

/** Las fotos que se comparten: el cuadro solo, enmarcado con sus insignias, o todos juntos. Delante puede ir la pose final. */
const DARK = '#07070f'
const QUALITY = 0.92
/** Lado largo del collage: se ve bien en grande y pesa poco. */
const MAX_SIDE = 2400

/** Filas y columnas para que el collage quede lo más cuadrado posible, sin dejar casi vacía la última fila. */
export function gridFor(n: number, aspect: number): { cols: number; rows: number } {
  const all = Array.from({ length: n }, (_, i) => ({ cols: i + 1, rows: Math.ceil(n / (i + 1)) }))
  const cost = ({ cols, rows }: { cols: number; rows: number }) => Math.abs(Math.log((cols * aspect) / rows)) + (0.8 * (cols * rows - n)) / n
  return all.reduce((a, b) => (cost(b) < cost(a) ? b : a))
}

const medals = new Map<BadgeId, Promise<HTMLImageElement>>()
function medalImage(id: BadgeId): Promise<HTMLImageElement> {
  let m = medals.get(id)
  if (!m) {
    const img = new Image()
    img.src = `data:image/svg+xml,${encodeURIComponent(medal(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" '))}`
    medals.set(id, (m = img.decode().then(() => img)))
  }
  return m
}

const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('sin imagen'))), 'image/jpeg', QUALITY))
const paper = (w: number, h: number, color: string): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  const g = c.getContext('2d')!
  g.fillStyle = color
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  return [c, g]
}

/** Medidas del marco de foto: blanco alrededor y, abajo, sitio para las insignias. */
const frameOf = (w: number, h: number) => ({ edge: Math.max(w, h) * 0.03, strip: Math.min(w, h) * 0.2 })

/** Un cuadro en su marco, dentro de g. */
async function framed(g: CanvasRenderingContext2D, art: CanvasImageSource, badges: readonly BadgeId[], x: number, y: number, w: number, h: number, strip: number): Promise<void> {
  const { edge } = frameOf(w, h)
  g.fillStyle = '#fff'
  g.fillRect(x, y, w + edge * 2, h + edge * 2 + strip)
  g.drawImage(art, x + edge, y + edge, w, h)
  if (!strip || !badges.length) return
  const step = Math.min(strip * 1.08, w / badges.length)
  const size = step * 0.92
  const images = await Promise.all(badges.map(medalImage))
  images.forEach((m, i) => g.drawImage(m, x + edge + w / 2 + (i - badges.length / 2) * step + (step - size) / 2, y + edge * 1.5 + h + (strip - size) / 2, size, size))
}

/** El dibujo y, si se pide, el personaje delante. */
async function artOf(p: Picture, pose: boolean): Promise<HTMLCanvasElement> {
  const art = await createImageBitmap(new Blob([p.jpeg], { type: 'image/jpeg' }))
  const [c, g] = paper(art.width, art.height, DARK)
  g.drawImage(art, 0, 0)
  art.close()
  if (pose && p.pose) {
    const front = await createImageBitmap(new Blob([p.pose], { type: 'image/png' }))
    g.drawImage(front, 0, 0, c.width, c.height)
    front.close()
  }
  return c
}

/** Un cuadro, con lo que se pida: las insignias van debajo, en un marco. Sin nada, el cuadro tal cual. */
export async function photo(p: Picture, { medals, pose }: Extras): Promise<Blob> {
  const framing = medals && p.badges.length > 0
  if (!framing && !(pose && p.pose)) return new Blob([p.jpeg], { type: 'image/jpeg' })
  const art = await artOf(p, pose)
  if (!framing) return jpeg(art)
  const { width: w, height: h } = art
  const { edge, strip } = frameOf(w, h)
  const [c, g] = paper(w + edge * 2, h + edge * 2 + strip, '#fff')
  await framed(g, art, p.badges, 0, 0, w, h, strip)
  return jpeg(c)
}

/** Todos los cuadros en una sola foto. */
export async function collage(pictures: readonly Picture[], { medals: showMedals, pose }: Extras): Promise<Blob> {
  const arts = await Promise.all(pictures.map((p) => artOf(p, pose)))
  const w = Math.max(...arts.map((a) => a.width))
  const h = Math.max(...arts.map((a) => a.height))
  const { edge, strip: room } = frameOf(w, h)
  const strip = showMedals && pictures.some((p) => p.badges.length) ? room : 0
  const [cw, ch] = [w + edge * 2, h + edge * 2 + strip]
  const { cols, rows } = gridFor(arts.length, cw / ch)
  const gap = Math.max(w, h) * 0.05
  const [W, H] = [cols * (cw + gap) + gap, rows * (ch + gap) + gap]
  const k = Math.min(1, MAX_SIDE / Math.max(W, H))
  const [c, g] = paper(W * k, H * k, DARK)
  g.scale(k, k)
  for (const [i, art] of arts.entries()) {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? arts.length - row * cols : cols // la última fila, centrada
    const x = (W - inRow * (cw + gap) + gap) / 2 + (i % cols) * (cw + gap)
    // Si el cuadro tiene otra forma (se giró el aparato), cabe entero en el mismo marco.
    const q = Math.min(w / art.width, h / art.height)
    const [aw, ah] = [art.width * q, art.height * q]
    const [fit, f] = paper(w, h, DARK)
    f.drawImage(art, (w - aw) / 2, (h - ah) / 2, aw, ah)
    await framed(g, fit, pictures[i].badges, x, gap + row * (ch + gap), w, h, strip)
  }
  return jpeg(c)
}
