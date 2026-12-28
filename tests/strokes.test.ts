import { describe, expect, it } from 'vitest'
import { Pen, pickStrokes, STROKES, type Piece } from '../src/bailar/visuals/strokes'
import { seeded } from './helpers'

const R = 10
/** Un gesto de 600 px en trozos de `step`. */
const draw = (id: (typeof STROKES)[number], step: number): Piece[] => {
  const pen = new Pen(id, { x: 0, y: 0 })
  const out: Piece[] = []
  for (let x = step; x <= 600; x += step) out.push(...pen.to({ x, y: 40 * Math.sin(x / 90) }, R))
  return [...out, ...pen.end(R)]
}
const spots = (p: Piece) => (p.kind === 'line' ? p.pts : [p])

describe('trazos', () => {
  it('con el dado cada parte lleva uno distinto, y cambian de un cuadro a otro', () => {
    const rnd = seeded(4)
    const a = pickStrokes('random', rnd)
    expect(new Set(Object.values(a)).size).toBe(6)
    expect(pickStrokes('random', rnd)).not.toEqual(a)
    expect(new Set(Object.values(pickStrokes('hearts')))).toEqual(new Set(['hearts']))
  })
  it.each(STROKES.filter((s) => s !== 'curve'))('%s: sigue el gesto de punta a punta, sin alejarse ni dejar huecos', (id) => {
    const all = draw(id, 12).flatMap(spots)
    for (const q of all) expect(Math.abs(q.y - 40 * Math.sin(q.x / 90))).toBeLessThan(R * 4)
    const xs = all.map((q) => q.x).sort((a, b) => a - b)
    expect(xs[0]).toBeLessThan(R * 4)
    expect(xs.at(-1)).toBeGreaterThan(600 - R * 4)
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeLessThan(R * 9))
  })
  it('las figuritas salen igual de juntas con el cuerpo despacio o deprisa', () => {
    const count = (step: number) => draw('stars', step).filter((p) => p.kind === 'shape').length
    expect(Math.abs(count(3) - count(50))).toBeLessThanOrEqual(1)
  })
})
