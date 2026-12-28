import { describe, expect, it } from 'vitest'
import { BeatTracker } from '../src/bailar/music/beat'
import { HEARING } from '../src/bailar/music/config'
import { Hearing } from '../src/bailar/music/hearing'
import { chatter, join, mix, noise, PATTERNS, RATE, song } from './sounds'

const CHUNK = Math.round(RATE / 60)
const play = (x: Float32Array, push: (s: Float32Array, t: number) => void) => { for (let i = 0; i < x.length; i += CHUNK) push(x.subarray(i, i + CHUNK), i / RATE) }
/** Peor distancia a los golpes de verdad (que empiezan en `from`) desde el segundo `after`. */
function track(x: Float32Array, bpm: number, after = 8, from = 0) {
  const b = new BeatTracker(RATE)
  let worst = 0
  let sure = true
  play(x, (s, t) => {
    b.push(s)
    if (t < after) return
    sure &&= b.confident
    const beats = (b.time - b.offset(b.time) - from) / (60 / bpm)
    worst = Math.max(worst, Math.abs(beats - Math.round(beats)) * (60 / bpm))
  })
  return { b, worst, sure }
}

describe('ritmo por micrófono', () => {
  const cases = Object.keys(PATTERNS).flatMap((p) => [84, 100, 128].map((bpm) => [p, bpm] as const))
  it.each(cases)('%s a %i: acierta el tempo y el golpe', (p, bpm) => {
    const { b, worst, sure } = track(song(p, bpm, 14), bpm)
    expect(sure).toBe(true)
    expect(Math.abs(60 / b.period - bpm)).toBeLessThan(1.5)
    expect(worst).toBeLessThan(0.05)
  })
  it('aguanta gritos encima', () => {
    const { worst, sure } = track(mix(song('reguetón', 100, 18, { noise: 0.02 }), chatter(18)), 100)
    expect(sure).toBe(true)
    expect(worst).toBeLessThan(0.06)
  })
  it('sigue el cambio de canción', () => {
    expect(track(join(song('pop', 100, 12), song('reguetón', 88, 14)), 88, 21, 12).worst).toBeLessThan(0.06)
  })
  it.each([['ruido', noise(14, 0.02)], ['voces', mix(chatter(14), noise(14, 0.004))], ['silencio', new Float32Array(RATE * 14)], ['una nota larga', Float32Array.from({ length: RATE * 14 }, (_, i) => 0.1 * Math.sin(i * 0.09))]])(
    'no se inventa ritmo con %s', (_, x) => { const b = new BeatTracker(RATE); play(x, (s) => { b.push(s); expect(b.confident).toBe(false) }) })
  it('nunca late más de 2,5 veces por segundo', () => {
    const { b } = track(song('salsa choke', 180, 14), 90)
    expect(b.period).toBeGreaterThanOrEqual(60 / HEARING.bpm.max - 0.01)
  })
})

describe('escuchar la sala', () => {
  const hear = (x: Float32Array, ignore: (t: number) => boolean = () => false) => {
    const h = new Hearing(RATE)
    let from = -1
    let end = -1
    let jump = 0
    let last = 0
    play(x, (s, t) => {
      h.push(s, ignore(t))
      if (h.heard && from < 0) from = t
      if (h.ended && end < 0) end = t
      jump = Math.max(jump, Math.abs(h.pulse - last)); last = h.pulse
    })
    return { h, from, end, jump }
  }
  it('empieza con la música y acaba tras 8 s de silencio', () => {
    const { from, end } = hear(join(noise(12, 0.002), song('pop', 110, 14), noise(12, 0.002)))
    expect(from).toBeGreaterThan(12); expect(from).toBeLessThan(14)
    expect(end).toBeGreaterThan(33); expect(end).toBeLessThan(36)
  })
  it('un hueco entre canciones, un trozo suave o la sala en silencio no acaban nada', () => {
    expect(hear(join(song('pop', 110, 10), noise(5, 0.002), song('rock', 96, 8))).end).toBe(-1)
    expect(hear(join(song('pop', 110, 10), song('pop', 110, 12, { volume: 0.05 }))).end).toBe(-1)
    const room = hear(noise(20, 0.0005))
    expect([room.from, room.end]).toEqual([-1, -1])
  })
  it('la voz del juego no cuenta como música ni estropea el pulso', () => {
    expect(hear(chatter(6), () => true).from).toBe(-1)
    const talk = (t: number) => t > 10 && t < 13
    const x = mix(song('reguetón', 100, 18), join(new Float32Array(RATE * 10), chatter(3, 0.4)))
    const { h } = hear(x, talk)
    expect(h.beat.confident).toBe(true)
    const beats = (h.beat.time - h.beat.offset(h.beat.time)) / 0.6
    expect(Math.abs(beats - Math.round(beats)) * 0.6).toBeLessThan(0.05)
  })
  it('a tiempo cuenta parte del compás, no todo', () => {
    const h = new Hearing(RATE)
    let on = 0
    let all = 0
    play(song('pop', 120, 14), (s, t) => { h.push(s); if (t > 8) { all++; if (h.onBeat) on++ } })
    expect(on / all).toBeGreaterThan(0.3)
    expect(on / all).toBeLessThan(0.5)
  })
})

describe('con el reconocedor de música', () => {
  /** score(t) = lo que contesta el reconocedor; null = no contesta. */
  const hear = (x: Float32Array, score: (t: number) => number | null) => {
    const h = new Hearing(RATE)
    h.start()
    const out = { from: -1, end: -1, since: 0 }
    let next = 1
    play(x, (s, t) => {
      h.push(s)
      if (t >= next) { const v = score(t); if (v !== null) h.judge(v); next += 0.5 }
      if (h.heard && out.from < 0) out.from = t
      if (h.ended && out.end < 0) { out.end = t; out.since = h.since }
    })
    return out
  }
  const people = (s: number) => mix(chatter(s, 0.2), noise(s, 0.004))
  it('las voces no empiezan la partida, y al acabar la canción no la alargan', () => {
    const r = hear(join(people(6), song('pop', 110, 14), people(14)), (t) => (t > 6.5 && t < 20.5 ? 0.9 : 0.02))
    expect(r.from).toBeGreaterThan(6.5); expect(r.from).toBeLessThan(8.5)
    expect(r.end).toBeGreaterThan(26); expect(r.end).toBeLessThan(29)
    expect(Math.abs(r.end - r.since - 20)).toBeLessThan(1) // sabe cuándo paró de verdad
  })
  it('si queda todo en silencio, acaba antes', () => {
    const r = hear(join(song('pop', 110, 12), noise(10, 0.002)), (t) => (t < 12.5 ? 0.9 : 0))
    expect(r.end).toBeGreaterThan(15); expect(r.end).toBeLessThan(18)
  })
  it('un trozo de 6 s que no reconoce, con el sonido igual, no acaba nada', () => {
    expect(hear(song('pop', 110, 26), (t) => (t > 10 && t < 16 ? 0.02 : 0.8)).end).toBe(-1)
  })
  it('una falsa alarma suelta no empieza nada', () => {
    expect(hear(people(14), (t) => (Math.floor(t * 2) % 6 === 0 ? 0.5 : 0.02)).from).toBe(-1)
  })
  it('si deja de contestar, sigue por volumen', () => {
    const r = hear(join(song('pop', 110, 16), noise(12, 0.002)), (t) => (t < 5 ? 0.9 : null))
    expect(r.end).toBeGreaterThan(23); expect(r.end).toBeLessThan(26)
  })
})
