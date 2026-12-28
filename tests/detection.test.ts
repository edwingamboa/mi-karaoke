import { describe, expect, it } from 'vitest'
import { DETECTION } from '../src/bailar/body/config'
import { Presence } from '../src/bailar/body/presence'
import { QualityGovernor } from '../src/bailar/body/quality'
import { bump, jump, pose, Sim, ASPECT, type Body } from './helpers'

/** Niña lejos, adulto cerca, y al mínimo de 15 detecciones por segundo. */
const people = [
  { name: 'niña, 15 fps', b: { h: 0.5, floor: 0.85 }, fps: 15 },
  { name: 'niña, 30 fps', b: { h: 0.5, floor: 0.85 }, fps: 30 },
  { name: 'adulto cerca, 15 fps', b: { h: 0.75, floor: 0.95 }, fps: 15 },
]

describe('calibración', () => {
  it('termina tras unos 3 s de pie', () => {
    const s = new Sim()
    s.tracker.startCalibration()
    s.run(2500, () => ({}))
    expect(s.calibrated).toBe(0)
    s.run(1000, () => ({}))
    expect(s.calibrated).toBe(1)
  })
  it('espera si no se ve el cuerpo entero', () => {
    const s = new Sim()
    s.tracker.startCalibration()
    s.run(5000, () => ({ floor: 1.15 })) // pies fuera
    expect(s.calibrated).toBe(0)
    expect(s.progress).toBe(0)
    s.run(3500, () => ({}))
    expect(s.calibrated).toBe(1)
  })
  it('no calibra a alguien agachado', () => {
    const s = new Sim()
    s.tracker.startCalibration()
    s.run(5000, () => ({ squat: 0.3 }))
    expect(s.calibrated).toBe(0)
  })
})

describe.each(people)('movimientos ($name)', ({ b, fps }) => {
  const ready = () => new Sim(fps).calibrate(b)

  it('cuenta cada salto una sola vez', () => {
    const s = ready()
    for (let i = 0; i < 5; i++) s.run(400, jump(0.13, b)).run(500, () => b)
    expect(s.moves).toEqual(Array(5).fill('jump'))
  })
  it('levantar los brazos cuenta una vez hasta que bajan', () => {
    const s = ready()
    s.run(400, (k) => ({ ...b, arms: -1 + 2 * k })).run(2000, () => ({ ...b, arms: 1 }))
    expect(s.count('armsUp')).toBe(1)
    s.run(400, (k) => ({ ...b, arms: 1 - 2 * k })).run(400, (k) => ({ ...b, arms: -1 + 2 * k })).run(400, () => ({ ...b, arms: 1 }))
    expect(s.moves).toEqual(['armsUp', 'armsUp'])
  })
  it('agacharse cuenta una vez y no se confunde con saltar al subir', () => {
    const s = ready()
    for (let i = 0; i < 3; i++) s.run(1200, (k) => ({ ...b, squat: 0.25 * bump(k) })).run(400, () => b)
    expect(s.moves).toEqual(['squat', 'squat', 'squat'])
  })
  it('mantenerse agachado mucho rato sigue siendo uno', () => {
    const s = ready()
    s.run(400, (k) => ({ ...b, squat: 0.25 * k })).run(6000, () => ({ ...b, squat: 0.25 })).run(400, (k) => ({ ...b, squat: 0.25 * (1 - k) }))
    expect(s.moves).toEqual(['squat'])
  })
  it('quieta no detecta nada y la energía es casi 0', () => {
    const s = ready().run(10000, () => b)
    expect(s.moves).toEqual([])
    expect(s.energy).toBeLessThan(8)
  })
})

describe('falsos positivos', () => {
  it('acercarse y alejarse andando no es saltar ni agacharse', () => {
    const s = new Sim().calibrate()
    s.run(4000, (k) => ({ h: 0.7 - 0.2 * k, floor: 0.92 - 0.1 * k })).run(4000, (k) => ({ h: 0.5 + 0.2 * k, floor: 0.82 + 0.1 * k }))
    expect(s.moves).toEqual([])
  })
  it('ponerse de puntillas o bailar de lado no es saltar', () => {
    const s = new Sim().calibrate()
    s.run(4000, (k) => ({ x: 0.5 + 0.1 * Math.sin(k * 25), lift: 0.015 * bump((k * 6) % 1) }))
    expect(s.count('jump')).toBe(0)
  })
  it('tras cambiar de distancia sigue detectando saltos', () => {
    const far = { h: 0.5, floor: 0.82 }
    const s = new Sim().calibrate().run(3000, (k) => ({ h: 0.7 - 0.2 * k, floor: 0.92 - 0.1 * k })).run(3000, () => far)
    s.run(400, jump(0.13, far)).run(500, () => far)
    expect(s.moves).toEqual(['jump'])
  })
})

describe('giros y laterales', () => {
  describe.each(people)('$name', ({ b, fps }) => {
    it.each([[1, 1100, false], [-1, 1100, false], [1, 2600, false], [1, 1100, true]])('una vuelta cuenta una vez (sentido %i, %i ms, detector confundido: %s)', (dir, ms, confused) => {
      const s = new Sim(fps).calibrate(b).run(500, () => b)
      s.run(ms, (k) => ({ ...b, turn: dir * k, confused })).run(1500, () => b)
      expect(s.count('spin')).toBe(1)
      expect(s.count('left') + s.count('right')).toBe(0)
      expect(s.presence).toEqual([])
    })
    it('un paso o una inclinación van al lado que toca, en espejo', () => {
      const step = new Sim(fps).calibrate(b).run(400, (k) => ({ ...b, x: 0.5 - (0.22 * b.h / ASPECT) * k })).run(800, () => ({ ...b, x: 0.5 - 0.22 * b.h / ASPECT }))
      expect(step.moves).toEqual(['right'])
      const lean = new Sim(fps).calibrate(b).run(400, (k) => ({ ...b, lean: 0.3 * k })).run(800, () => ({ ...b, lean: 0.3 }))
      expect(lean.moves).toEqual(['left'])
    })
  })
  it.each(people)('pasos de lado a lado sin prisa: cuenta todos, cada uno a su lado ($name)', ({ b, fps }) => {
    for (const [size, ms] of [[0.15, 700], [0.2, 900], [0.25, 500], [0.13, 350]]) {
      const d = (size * b.h!) / ASPECT
      const s = new Sim(fps).calibrate(b)
      const ease = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * k) // arranca y frena, como un paso de verdad
      for (let i = 0; i < 4; i++) s.run(ms, (k) => ({ ...b, x: 0.5 - d * ease(k) })).run(300, () => ({ ...b, x: 0.5 - d })).run(ms, (k) => ({ ...b, x: 0.5 - d * (1 - ease(k)) })).run(300, () => b)
      expect(s.moves, `${size} en ${ms} ms`).toEqual(Array(4).fill(['right', 'left']).flat())
    }
  })
  it.each(people)('una inclinación pequeña también cuenta ($name)', ({ b, fps }) => {
    const s = new Sim(fps).calibrate(b).run(600, (k) => ({ ...b, lean: -0.16 * k })).run(500, () => ({ ...b, lean: -0.16 }))
    expect(s.moves).toEqual(['right'])
  })
  it.each(people)('abrir una pierna a un lado, sin moverse del sitio, cuenta una vez y no es menear la cadera ($name)', ({ b, fps }) => {
    const s = new Sim(fps).calibrate(b)
    for (let i = 0; i < 3; i++) s.run(700, (k) => ({ ...b, kickR: 0.32 * bump(k) })).run(400, () => b).run(700, (k) => ({ ...b, kickL: 0.32 * bump(k) })).run(400, () => b)
    expect(s.moves).toEqual(Array(3).fill(['right', 'left']).flat())
  })
  it('una imagen suelta con el cuerpo al revés no estropea la vuelta ni la inventa', () => {
    const s = new Sim(30).calibrate()
    s.run(1200, (k) => ({ turn: k })).run(500, () => ({})) // vuelta limpia
    const spins = s.count('spin')
    expect(spins).toBe(1)
    // de frente, brazos arriba: el detector duda de vez en cuando (visto en un iPad de verdad)
    for (let i = 0; i < 40; i++) s.run(250, () => ({ arms: 1 })).run(30, () => ({ arms: 1, turn: [0.4, 0.28, 0.1][i % 3] }))
    expect(s.count('spin')).toBe(1)
    const one = new Sim(30).calibrate()
    one.run(1200, (k) => ({ turn: Math.abs(k - 0.4) < 0.015 ? 0.08 : k })).run(600, () => ({}))
    expect(one.count('spin')).toBe(1)
  })
  it('ponerse de lado y volver, o quedarse de espaldas, no es una vuelta', () => {
    const s = new Sim().calibrate()
    for (let i = 0; i < 6; i++) s.run(900, (k) => ({ turn: 0.25 * bump(k) })).run(900, (k) => ({ turn: -0.25 * bump(k) }))
    s.run(700, (k) => ({ turn: 0.5 * k })).run(3000, () => ({ turn: 0.5 })).run(700, (k) => ({ turn: 0.5 - 0.5 * k }))
    expect(s.count('spin')).toBe(0)
  })
  it('la vuelta cuenta al quedar de frente, no antes; y mientras gira no pinta', () => {
    const s = new Sim(30).calibrate()
    const wave = (k: number) => ({ armL: 0.25 + 0.2 * Math.sin(k * 25) })
    s.run(1600, (k) => ({ turn: 0.95 * k, ...wave(k) }))
    expect(s.count('spin')).toBe(0)
    const painted = s.throws.length
    s.run(1600, (k) => ({ turn: 0.4 + 0.55 * (1 - k), ...wave(k) })) // sigue de espaldas
    expect(s.throws.length).toBe(painted)
    const t = new Sim(30).calibrate().run(1200, (k) => ({ turn: k }))
    expect(t.count('spin')).toBe(0)
    t.run(400, () => ({}))
    expect(t.count('spin')).toBe(1)
    t.run(1500, wave)
    expect(t.throws.length).toBeGreaterThan(5) // de frente, vuelve a pintar
  })
  it('varias vueltas seguidas cambian de cuadro una vez, al parar, o cada varios segundos si no para', () => {
    const three = new Sim(30).calibrate().run(3300, (k) => ({ turn: 3 * k })).run(1500, () => ({}))
    expect(three.count('spin')).toBe(1)
    expect(new Sim().calibrate().run(12000, (k) => ({ turn: 12 * k })).count('spin')).toBeLessThanOrEqual(3)
  })
  it('caminar despacio, menear la cadera o un salto del detector no son laterales', () => {
    const s = new Sim().calibrate().run(5000, (k) => ({ x: 0.5 + 0.25 * k })).run(4000, (k) => ({ x: 0.75, sway: 0.06 * Math.sin(k * 25) }))
    s.run(300, () => ({ x: 0.2 })).run(1000, () => ({ x: 0.2 }))
    expect(s.moves).toEqual([])
  })
})

describe('vaivenes', () => {
  describe.each(people)('$name', ({ b, fps }) => {
    const only = (at: (s: number) => Partial<Body>) => { const s = new Sim(fps).calibrate(b); s.run(5000, (k) => ({ ...b, ...at(k * 5) })); return new Set(s.moves) }
    const arm = (s: number, shift = 0) => 0.25 + 0.17 * Math.sin(s * 5 + shift)
    it('olas: un brazo sube y el otro baja', () => { const m = only((s) => ({ armL: arm(s), armR: arm(s, Math.PI) })); expect(m.has('wave')).toBe(true); expect(m.has('pump')).toBe(false) })
    it('los dos brazos arriba y abajo', () => { const m = only((s) => ({ armL: arm(s), armR: arm(s) })); expect(m.has('pump')).toBe(true); expect(m.has('wave')).toBe(false) })
    it('un solo brazo no son olas', () => { expect(only((s) => ({ armL: arm(s) }))).toEqual(new Set()) })
    it('quieta o moviendo un poquito los brazos, nada', () => { expect(only((s) => ({ armL: 0.08 + 0.02 * Math.sin(s * 5) }))).toEqual(new Set()) })
  })
  it('levantar los brazos una vez no es un vaivén', () => {
    const s = new Sim().calibrate().run(500, (k) => ({ arms: -1 + 2 * k })).run(500, (k) => ({ arms: 1 - 2 * k })).run(2000, () => ({}))
    expect(s.moves).toEqual(['armsUp'])
  })
})

describe('energía', () => {
  it('bailar mucho da más que bailar poco', () => {
    const dance = (amp: number) => new Sim().calibrate().run(4000, (k) => ({ arms: -0.2 + amp * Math.sin(k * 40), x: 0.5 + 0.04 * amp * Math.sin(k * 25) })).energy
    const soft = dance(0.3)
    const hard = dance(1.1)
    expect(soft).toBeGreaterThan(5)
    expect(hard).toBeGreaterThan(soft + 20)
    expect(hard).toBeLessThanOrEqual(100)
  })
  it('no depende de la distancia', () => {
    const at = (h: number) => new Sim(20, 0).calibrate({ h }).run(4000, (k) => ({ h, arms: 0.6 * Math.sin(k * 30) })).energy
    expect(Math.abs(at(0.45) - at(0.75))).toBeLessThan(3)
  })
})

describe('encuadre', () => {
  it('avisa al salir y al volver, sin inventar movimientos', () => {
    const s = new Sim().calibrate().run(2000, () => null)
    expect(s.presence).toEqual([{ visible: false, hint: 'nobody' }])
    const other = { h: 0.55, x: 0.6, floor: 0.8 }
    s.run(2000, () => other)
    expect(s.presence.at(-1)).toEqual({ visible: true, hint: null })
    expect(s.moves).toEqual([])
    s.run(400, jump(0.13, other)).run(500, () => other)
    expect(s.moves).toEqual(['jump'])
  })
  it('si vuelve ya bailando, los retos siguen contando', () => {
    const dance = (k: number) => ({ squat: 0.04 * bump((k * 5) % 1), arms: Math.sin(k * 30), x: 0.5 + 0.05 * Math.sin(k * 12) })
    const s = new Sim().calibrate().run(2000, () => null).run(3500, dance)
    s.moves.length = 0
    for (let i = 0; i < 3; i++) s.run(1500, (k) => ({ squat: 0.24 * bump(k) }))
    expect(s.count('squat')).toBe(3)
    s.run(400, jump()).run(500, () => ({}))
    expect(s.count('jump')).toBe(1)
  })
  it('un parpadeo del detector no cuenta como salir', () => {
    const s = new Sim().calibrate().run(500, () => null).run(1000, () => ({}))
    expect(s.presence).toEqual([])
  })
  it('dice hacia dónde moverse en la imagen en espejo', () => {
    const check = (b: Parameters<typeof pose>[0]) => new Presence(DETECTION.presence).check({ t: 0, aspect: ASPECT, points: pose(b) }, true)
    expect(check({})).toBeNull()
    expect(check({ h: 1.2, floor: 1.4 })).toBe('stepBack')
    expect(check({ x: 0.02 })).toBe('moveLeft') // izquierda de la cámara = derecha del espejo
    expect(check({ x: 0.98 })).toBe('moveRight')
  })
})

describe('calidad', () => {
  it('baja la resolución solo si va lento un rato seguido', () => {
    const g = new QualityGovernor(DETECTION.quality)
    const cuts: number[] = []
    for (let t = 0; t <= 20000; t += 1000) if (g.shouldReduce(t, t < 3000 || t > 5000 ? 10 : 20, 60)) cuts.push(t)
    expect(cuts).toEqual([10000, 19000])
  })
})
