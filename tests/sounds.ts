import { seeded } from './helpers'

export const RATE = 16000
type Hit = 'kick' | 'snare' | 'hat'
/** Patrones en semicorcheas de un compás de 4 golpes. */
export const PATTERNS: Record<string, Partial<Record<Hit, string>>> = {
  'pop': { kick: 'x---x---x---x---', snare: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-' },
  'reguetón': { kick: 'x---x---x---x---', snare: '---x--x----x--x-', hat: 'x-x-x-x-x-x-x-x-' },
  'rock': { kick: 'x-----x-x-------', snare: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-' },
  'salsa choke': { kick: 'x---x---x---x-x-', snare: '--x---x---x---x-', hat: 'xxxxxxxxxxxxxxxx' },
}

/** Canción sintética: batería, bajo y un colchón; sin graves de verdad, como llega a un micrófono pequeño. */
export function song(pattern: string, bpm: number, seconds: number, { noise = 0.004, volume = 0.2, jitter = 0.006, at = 0 } = {}): Float32Array {
  const rnd = seeded(7)
  const out = new Float32Array(Math.round((seconds + at) * RATE))
  const add = (t: number, len: number, f: (s: number) => number) => { for (let i = Math.max(0, Math.round(t * RATE)), k = 0; k < len * RATE && i < out.length; i++, k++) out[i] += volume * f(k / RATE) }
  const six = 60 / bpm / 4
  for (let n = 0; n * six < seconds - 0.3; n++) {
    const t = at + n * six + (rnd() - 0.5) * jitter * 2
    const on = (h: Hit) => PATTERNS[pattern][h]?.[n % 16] === 'x'
    if (on('kick')) add(t, 0.16, (s) => 0.9 * Math.exp(-s * 26) * Math.sin(2 * Math.PI * (75 * s + 5 * (1 - Math.exp(-s * 40)))))
    if (on('snare')) add(t, 0.12, (s) => 0.5 * Math.exp(-s * 34) * (rnd() * 2 - 1))
    if (on('hat')) add(t, 0.04, (s) => 0.16 * Math.exp(-s * 90) * (rnd() * 2 - 1))
    if (n % 8 === 0) { const f = [220, 262, 196, 247][(n / 8) % 4]; add(t, six * 8, (s) => 0.12 * Math.sin(2 * Math.PI * f * s) + 0.07 * Math.sin(2 * Math.PI * f * 2.5 * s)) }
  }
  for (let i = 0; i < out.length; i++) out[i] += noise * (rnd() * 2 - 1)
  return out
}
/** Voces y gritos sin ritmo. */
export function chatter(seconds: number, volume = 0.15, seed = 3): Float32Array {
  const rnd = seeded(seed)
  const out = new Float32Array(Math.round(seconds * RATE))
  for (let t = 0; t < seconds; t += 0.15 + rnd() * 0.8) {
    const f = 250 + rnd() * 500, len = 0.1 + rnd() * 0.4
    for (let k = 0, i = Math.round(t * RATE); k < len * RATE && i < out.length; k++, i++) { const s = k / RATE; out[i] += volume * Math.sin(Math.PI * s / len) * (Math.sin(2 * Math.PI * f * s) + 0.4 * Math.sin(2 * Math.PI * f * 3 * s)) }
  }
  return out
}
export const noise = (seconds: number, level: number, seed = 5): Float32Array => { const rnd = seeded(seed); return Float32Array.from({ length: Math.round(seconds * RATE) }, () => level * (rnd() * 2 - 1)) }
export const mix = (...all: Float32Array[]): Float32Array => Float32Array.from({ length: Math.max(...all.map((a) => a.length)) }, (_, i) => all.reduce((s, a) => s + (a[i] ?? 0), 0))
export const join = (...all: Float32Array[]): Float32Array => { const out = new Float32Array(all.reduce((s, a) => s + a.length, 0)); let i = 0; for (const a of all) { out.set(a, i); i += a.length } return out }
