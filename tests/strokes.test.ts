import { describe, expect, it } from 'vitest'
import { pickStrokes, STROKES } from '../src/bailar/visuals/strokes'
import { Walk, type Print } from '../src/bailar/visuals/sponges'
import { seeded } from './helpers'

const R = 10
/** Un gesto de 600 px en trozos de `step`. Sin navegador no hay huellas que dibujar: importa dónde caen. */
const draw = (style: (typeof STROKES)[number], step: number, dry = 0): Print[] => {
  const walk = new Walk({ style, pick: (_n, d) => (d ? 'seca' : 'mojada') as never, under: () => 'aguada' as never }, { x: 0, y: 0 })
  const out: Print[] = []
  for (let x = step; x <= 600; x += step) out.push(...walk.to({ x, y: 40 * Math.sin(x / 90) }, R, dry))
  return out
}

describe('trazos', () => {
  it('con el dado cada parte lleva uno distinto, y cambian de un cuadro a otro', () => {
    const rnd = seeded(4)
    const a = pickStrokes('random', rnd)
    expect(new Set(Object.values(a)).size).toBe(6)
    expect(pickStrokes('random', rnd)).not.toEqual(a)
    expect(new Set(Object.values(pickStrokes('hearts')))).toEqual(new Set(['hearts']))
  })
  it.each(STROKES)('%s: la esponja sigue el gesto de punta a punta, sin huecos', (id) => {
    for (const under of [false, true]) {
      const all = draw(id, 12).filter((p) => p.under === under)
      for (const q of all) expect(Math.abs(q.y - 40 * Math.sin(q.x / 90))).toBeLessThan(3)
      const xs = all.map((q) => q.x)
      expect(xs[0]).toBeLessThan(R * 2.5)
      expect(xs.at(-1)).toBeGreaterThan(600 - R * 4)
      xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeLessThan(R * 2.5))
    }
  })
  it('las huellas salen igual de juntas con el cuerpo despacio o deprisa; deprisa, secas', () => {
    const count = (step: number) => draw('stars', step).filter((p) => !p.under).length
    expect(Math.abs(count(3) - count(50))).toBeLessThanOrEqual(1)
    expect(draw('curve', 20, 1).some((p) => (p.image as unknown) === 'seca')).toBe(true)
  })
})
