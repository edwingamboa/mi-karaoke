import { describe, expect, it } from 'vitest'
import type { Movement } from '../src/bailar/body/types'
import { RULES } from '../src/bailar/rules/config'
import { Round } from '../src/bailar/rules/round'

function play(duration: number, energy: number, react?: (m: Movement) => boolean) {
  const r = new Round(duration)
  const log: string[] = []
  r.on('challenge', (c) => log.push(c.move))
  r.on('rest', () => log.push('rest'))
  r.on('completed', () => log.push('ok'))
  r.on('finale', () => log.push('finale'))
  r.on('passed', () => log.push('passed'))
  let ends = 0
  r.on('finished', () => { ends++ })
  r.start()
  for (let i = 0; i < duration * 20 + 100; i++) {
    r.update(0.05, energy)
    const c = r.challenge
    if (c && i % 20 === 0 && react?.(c)) r.move(c)
  }
  return { r, log, ends }
}

describe('ronda', () => {
  it('quieta: termina una sola vez, sin retos pero con una estrella', () => {
    const { r, ends, log } = play(90, 3)
    expect(ends).toBe(1)
    expect(r.stars).toBe(RULES.minStars)
    expect(log).not.toContain('ok')
  })
  it('más energía da más estrellas', () => {
    expect(play(90, 50).r.stars).toBe(14) // (79 + 11 × 2 de la fiesta final) × 50 / 350
    expect(play(90, 90).r.stars).toBeGreaterThan(play(90, 50).r.stars)
  })
  it('completar retos da estrellas y va alternando con descansos', () => {
    const { r, log } = play(90, 0, () => true)
    expect(r.challenges).toBeGreaterThanOrEqual(4)
    expect(r.stars).toBe(r.challenges * RULES.starsPerChallenge)
    expect(log.slice(0, 5)).toEqual(['armsUp', 'ok', 'jump', 'ok', 'rest'])
    expect(new Set(log)).toContain('squat')
  })
  it('en las tres duraciones aparecen los tres retos si se juega', () => {
    for (const d of [60, 90, 120]) expect(new Set(play(d, 40, () => true).log)).toEqual(new Set(['armsUp', 'jump', 'squat', 'rest', 'ok', 'finale']))
  })
  it('siempre termina en fiesta final, de 4 a 11 s', () => {
    for (const d of [60, 90, 120]) for (const react of [undefined, () => true]) for (const v of [0, 1, 2]) {
      const r = new Round(d, v)
      let last = ''
      let at = 0
      for (const e of ['challenge', 'rest', 'free', 'finale'] as const) r.on(e, () => { last = e; at = r.elapsed })
      for (let i = 0; !r.done; i++) { r.update(0.05, 40); const c = r.challenge; if (react?.() && c && i % 20 === 0) r.move(c) }
      expect(last).toBe('finale')
      expect(d - at).toBeGreaterThanOrEqual(RULES.minFinale - 0.1)
      expect(d - at).toBeLessThanOrEqual(RULES.finale + 0.1)
    }
  })
  it('cada partida cambia el orden de los retos', () => {
    const first = [0, 1, 2, 3].map((v) => { const r = new Round(90, v); while (!r.challenge) r.update(0.1, 0); return r.challenge })
    expect(first).toEqual(['armsUp', 'squat', 'jump', 'armsUp'])
  })
  it('otro movimiento no cuenta para el reto ni resta', () => {
    const r = new Round(90)
    while (!r.challenge) r.update(0.1, 0)
    expect(r.challenge).toBe('armsUp')
    for (let i = 0; i < 5; i++) r.move('squat')
    expect(r.stars).toBe(0)
    expect(r.challenge).toBe('armsUp')
    for (let i = 0; i < 3; i++) r.move('armsUp')
    expect(r.stars).toBe(3)
    r.move('armsUp') // ya no hay reto
    expect(r.stars).toBe(3)
  })
  it('intentarlo sin terminar también da premio', () => {
    const r = new Round(90)
    while (!r.challenge) r.update(0.1, 0)
    r.move('armsUp')
    while (r.challenge) r.update(0.1, 0)
    expect(r.stars).toBe(RULES.starsForTrying)
  })
  it('si no se llama a update (pausa), el reto espera', () => {
    const r = new Round(90)
    while (!r.challenge) r.update(0.1, 0)
    const t = r.elapsed
    r.update(0, 100)
    expect(r.elapsed).toBe(t)
    expect(r.challenge).toBe('armsUp')
  })
})
