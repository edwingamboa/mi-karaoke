import { describe, expect, it } from 'vitest'
import { DETECTION } from '../src/bailar/body/config'
import { Watchdog, type Rescue } from '../src/bailar/body/watchdog'

const cfg = DETECTION.watchdog
/** Hace correr el tiempo; sees/answers dicen si en ese momento hay cámara y detector. */
function run(ms: number, sees: (t: number) => boolean, answers: (t: number) => boolean, w = new Watchdog(cfg), from = 0) {
  const did: [number, Rescue][] = []
  if (!from) w.start(0)
  for (let t = from; t < from + ms; t += 50) {
    if (sees(t)) { w.frame(t); w.asked(t); if (answers(t)) w.answered() }
    if (t % cfg.checkMs === 0) { const r = w.check(t); if (r && r !== 'nudge') did.push([t, r]); else if (r && did.at(-1)?.[1] !== 'nudge') did.push([t, r]) }
  }
  return { w, did, what: did.map(([, r]) => r) }
}
const yes = () => true
const no = () => false

describe('vigilante de la cámara', () => {
  it('si todo va bien no toca nada', () => expect(run(60000, yes, yes).what).toEqual([]))
  it('un tirón corto no abre la cámara otra vez', () => {
    const { what, w } = run(6000, (t) => t < 2000 || t > 3500, yes)
    expect(what).toEqual(['nudge'])
    expect(w.stalled).toBe(false)
  })
  it('congelada: primero reanuda, luego la abre de nuevo, y si no hay manera pide ayuda', () => {
    const { did, what, w } = run(16000, (t) => t < 2000, yes)
    expect(what.filter((x) => x !== 'nudge').slice(0, 4)).toEqual(['camera', 'camera', 'camera', 'failCamera'])
    expect(did.find(([, r]) => r === 'camera')![0]).toBeLessThan(5500)
    expect(w.stalled).toBe(true)
  })
  it('si se recupera, los intentos empiezan de cero', () => {
    let on = true
    const w = new Watchdog(cfg)
    w.start(0)
    let opened = 0
    for (let t = 0; t < 120000; t += 50) {
      if (t % 10000 === 5000) on = false
      if (on) w.frame(t)
      if (t % cfg.checkMs === 0) { const r = w.check(t); expect(r).not.toBe('failCamera'); if (r === 'camera') { on = true; opened++ } }
    }
    expect(opened).toBe(12)
  })
  it('si el detector deja de contestar arranca otro; el primero tiene más tiempo', () => {
    const first = run(20000, yes, no).did[0]
    expect(first[1]).toBe('detector')
    expect(first[0]).toBeGreaterThan(cfg.firstDetectorMs)
    const later = run(9000, yes, (t) => t < 3000).did[0]
    expect(later[1]).toBe('detector')
    expect(later[0]).toBeLessThan(7000)
  })
  it('si el detector muere no espera, y al volver a la página da un respiro', () => {
    const { w } = run(1000, yes, yes)
    w.detectorDied()
    expect(w.check(1000)).toBe('detector')
    w.detectorLoading(1000)
    expect([w.check(1400), w.stalled]).toEqual([null, true])
    w.detectorBack(); w.frame(2000); w.grace(60000)
    expect([w.check(60100), w.stalled]).toEqual([null, false])
  })
})
