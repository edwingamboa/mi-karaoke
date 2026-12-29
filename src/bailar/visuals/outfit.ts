import type { Brush } from '../body/types'

export const PATTERNS = ['dots', 'stars', 'stripes', 'waves', 'rings', 'hearts', 'triangles', 'checks'] as const
export type Pattern = (typeof PATTERNS)[number]
export interface Style { color: string; pattern: Pattern }
/** Cada parte del cuerpo, con su color y su patrón. */
export type Outfit = Record<Brush, Style>

/** Seis colores por paleta, uno por parte del cuerpo; luminosos, porque el cuadro empieza oscuro. */
export const PALETTES = {
  neon: ['#00f0ff', '#ff2bd6', '#ffe14d', '#7cff6b', '#ff8a3d', '#a07bff'],
  selva: ['#3ddc84', '#c6f14b', '#ffd23f', '#ff7f50', '#19c3b2', '#f25fa0'],
  atardecer: ['#ff5e5b', '#ff9f45', '#ffd93d', '#ff6fb5', '#b76cff', '#ffe9c9'],
  mar: ['#19d3ff', '#3d85ff', '#7af5e6', '#b18cff', '#e8f7ff', '#ff8fc7'],
  // Sobrias, sin rosados ni lilas.
  acero: ['#3d6bff', '#5aa9ff', '#93a9bf', '#16b8b0', '#e6eef5', '#ffb52e'],
  tierra: ['#d98b4a', '#f0bd6b', '#b8563a', '#8fae5a', '#f3e2c2', '#4f9c96'],
  fuego: ['#ff3b30', '#ff7a1a', '#ffc21a', '#c9c9d4', '#fff1d6', '#b8402f'],
  cancha: ['#2fbf5b', '#f4f7f4', '#ffd21f', '#2f7bff', '#ff4b3e', '#a5e34f'],
} as const
export const PALETTE_NAMES: Record<PaletteId, string> = {
  neon: 'Neón', selva: 'Selva', atardecer: 'Atardecer', mar: 'Mar', acero: 'Acero', tierra: 'Tierra', fuego: 'Fuego', cancha: 'Cancha', random: 'Colores sorpresa', mine: 'Escoger mis colores',
}
/** random = colores nuevos en cada cuadro; mine = los que escogió quien juega. */
export type PaletteId = keyof typeof PALETTES | 'random' | 'mine'
export const PALETTE_IDS = [...Object.keys(PALETTES), 'random', 'mine'] as PaletteId[]

/** Uno por parte del cuerpo. */
export const MAX_MINE = 6
const RAINBOW = ['#ff2bd6', '#ff8a3d', '#ffe14d', '#7cff6b', '#00f0ff', '#a07bff', '#ff2bd6']
export const RAINBOW_WHEEL = `conic-gradient(${RAINBOW.join(',')})`
/** Rueda de colores en porciones iguales, para los botones. */
export const wheel = (colors: readonly string[]): string => {
  const a = 360 / colors.length
  return colors.length ? `conic-gradient(${colors.map((c, k) => `${c} ${k * a}deg ${k * a + a}deg`).join(',')})` : 'none'
}

const BRUSHES: Brush[] = ['handL', 'handR', 'footL', 'footR', 'head', 'hip']

export function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/**
 * Reparte colores y patrones al azar: cada cuadro sale distinto, aun con la misma paleta.
 * Si la propia (mine) tiene menos de seis colores, se repiten por igual.
 */
export function makeOutfit(palette: PaletteId, rnd: () => number = Math.random, mine: readonly string[] = []): Outfit {
  const turn = rnd() * 60
  const own = shuffle(mine, rnd)
  const colors = palette === 'random' || (palette === 'mine' && !own.length) ? BRUSHES.map((_, i) => hsl(turn + i * 60, 0.95, 0.63))
    : palette === 'mine' ? BRUSHES.map((_, i) => own[i % own.length]) : PALETTES[palette]
  const c = shuffle(colors, rnd)
  const p = shuffle(PATTERNS, rnd)
  return Object.fromEntries(BRUSHES.map((b, i) => [b, { color: c[i], pattern: p[i] }])) as Outfit
}

/** Las partes que no pintan en este cuadro van en gris. */
export const asleep = (outfit: Outfit, off: (b: Brush) => boolean): Outfit =>
  Object.fromEntries(BRUSHES.map((b) => [b, off(b) ? { ...outfit[b], color: '#5b5b6e' } : outfit[b]])) as Outfit

/** Mezcla con blanco (k > 0) o con negro (k < 0). */
export function shade(color: string, k: number): string {
  const to = k > 0 ? 255 : 0
  return `#${[1, 3, 5].map((i) => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (to - v) * Math.abs(k)).toString(16).padStart(2, '0') }).join('')}`
}

/** Menos luz que esto (0–255) no se distingue del cuadro vacío. */
const MIN_LIGHT = 62
/** Color de la rueda: tono en grados, viveza y luz 0–1. Los muy oscuros se aclaran lo justo para que se vean pintados. */
export function wheelColor(hue: number, sat: number, light: number): string {
  const f = (n: number) => { const k = (n + hue / 60) % 6; return 255 * light * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1))) }
  const c = [f(5), f(3), f(1)]
  const seen = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
  const lift = seen < MIN_LIGHT ? (MIN_LIGHT - seen) / (255 - seen) : 0
  return `#${c.map((v) => Math.round(v + (255 - v) * lift).toString(16).padStart(2, '0')).join('')}`
}
export const toNumber = (color: string): number => parseInt(color.slice(1), 16)

type Ctx = CanvasRenderingContext2D

export function mark(g: Ctx, kind: Pattern, x: number, y: number, r: number): void {
  g.beginPath()
  if (kind === 'stars') for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? r * 0.45 : r; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)) }
  else if (kind === 'triangles') { g.moveTo(x, y - r); g.lineTo(x + r * 0.95, y + r * 0.7); g.lineTo(x - r * 0.95, y + r * 0.7) }
  else if (kind === 'hearts') {
    g.moveTo(x, y + r)
    g.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.4)
    g.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r)
  } else if (kind === 'checks') g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6)
  else g.arc(x, y, r * 0.75, 0, 7)
  g.closePath()
  if (kind === 'rings') g.stroke()
  else g.fill()
}

/** Rellena un cuadrado de lado `size` con el color y su patrón. unit = separación del dibujo. */
export function paintPattern(g: Ctx, size: number, { color, pattern }: Style, unit: number): void {
  g.fillStyle = color
  g.fillRect(0, 0, size, size)
  // Los colores muy claros llevan el dibujo en oscuro; los demás, en claro.
  const [r, gr, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  const ink = shade(color, r * 0.3 + gr * 0.59 + b * 0.11 > 165 ? -0.42 : 0.62)
  g.fillStyle = g.strokeStyle = ink
  g.lineCap = 'round'
  if (pattern === 'stripes') {
    g.lineWidth = unit * 0.36
    for (let x = -size; x < size * 2; x += unit) { g.beginPath(); g.moveTo(x, -unit); g.lineTo(x + size * 0.6, size + unit); g.stroke() }
  } else if (pattern === 'waves') {
    g.lineWidth = unit * 0.26
    for (let y = -unit; y < size + unit; y += unit * 0.85) {
      g.beginPath()
      for (let x = -4; x <= size + 4; x += 4) g.lineTo(x, y + Math.sin((x / unit) * Math.PI) * unit * 0.24)
      g.stroke()
    }
  } else {
    g.lineWidth = unit * 0.15
    for (let j = 0; (j - 1) * unit * 0.87 < size; j++) for (let x = (j % 2) * unit * 0.5 - unit * 0.25; x < size + unit; x += unit) mark(g, pattern, x, j * unit * 0.87, unit * 0.31)
  }
}
