import { joints, onCanvas, SHOULDER, STAND, tall, type RigPose } from '../figure'
import { sway } from './brushes'
import type { DetectionConfig } from './config'
import { P, type Baseline, type Brush, type Point, type PoseFrame } from './types'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** Largo de los brazos y del tronco de una persona, en alturas. */
const HUMAN = { upper: 0.17, fore: 0.15, trunk: 0.3 }

/** De la persona al personaje, en espejo. Lo que no se ve se queda como estaba en `prev`. */
function fromBody(points: Point[], aspect: number, b: Baseline, prev: RigPose): RigPose {
  const h = b.height
  const X = (i: number) => (-points[i].x * aspect) / h
  const Y = (i: number) => points[i].y / h
  const ok = (...is: number[]) => is.every((i) => points[i].v >= 0.4)
  const out = { ...prev }

  const hipX = (X(P.hipL) + X(P.hipR)) / 2
  const hipY = (Y(P.hipL) + Y(P.hipR)) / 2
  const shX = (X(P.shoulderL) + X(P.shoulderR)) / 2
  const shY = (Y(P.shoulderL) + Y(P.shoulderR)) / 2
  if (ok(P.hipL, P.hipR, P.shoulderL, P.shoulderR)) {
    out.x = hipX
    out.rise = b.hipY / h - hipY
    out.lean = clamp(Math.atan2(shX - hipX, hipY - shY), -0.7, 0.7)
    out.head = clamp(Math.atan2(Y(8) - Y(7), Math.max(X(8) - X(7), 0.01)) / 2 + (X(P.nose) - shX - 0.15 * Math.tan(out.lean)) * 5, -0.5, 0.5)
  }

  const limb = (a: number, z: number, len: number): [number, number] => {
    const dx = (X(z) - X(a)) / len
    const dy = (Y(z) - Y(a)) / len
    const m = Math.hypot(dx, dy) || 1e-6
    const size = Math.min(m, 1) // el codo se encarga de que el brazo no se acorte
    return [(dx / m) * size, (dy / m) * size]
  }
  // En espejo, la izquierda de la persona queda a la izquierda de la pantalla.
  if (ok(P.shoulderL, P.elbowL)) [out.lux, out.luy] = limb(P.shoulderL, P.elbowL, HUMAN.upper)
  if (ok(P.elbowL, P.wristL)) [out.lfx, out.lfy] = limb(P.elbowL, P.wristL, HUMAN.fore)
  if (ok(P.shoulderR, P.elbowR)) [out.rux, out.ruy] = limb(P.shoulderR, P.elbowR, HUMAN.upper)
  if (ok(P.elbowR, P.wristR)) [out.rfx, out.rfy] = limb(P.elbowR, P.wristR, HUMAN.fore)

  const floor = b.ankleY / h
  if (ok(P.ankleL)) { out.lx = clamp(X(P.ankleL) - hipX, -0.45, 0.1); out.lup = clamp(floor - Y(P.ankleL), 0, 0.6) }
  if (ok(P.ankleR)) { out.rx = clamp(X(P.ankleR) - hipX, -0.1, 0.45); out.rup = clamp(floor - Y(P.ankleR), 0, 0.6) }
  // Pequeñas diferencias son ruido: pies en el suelo.
  if (out.lup < 0.025) out.lup = 0
  if (out.rup < 0.025) out.rup = 0
  return out
}

type Spot = { x: number; up: number }
const toward = (a: Spot, b: Spot, k: number): Spot => ({ x: a.x + (b.x - a.x) * k, up: a.up + (b.up - a.up) * k })

/** Qué parte de la postura se alisa junta, y el punto que dice lo deprisa que va. */
const GROUPS: { keys: (keyof RigPose)[]; points: number[]; sponge?: Brush }[] = [
  { keys: ['x', 'rise', 'lean', 'head'], points: [P.hipL, P.hipR, P.shoulderL, P.shoulderR, P.nose] },
  { keys: ['lux', 'luy', 'lfx', 'lfy'], points: [P.wristL], sponge: 'handL' },
  { keys: ['rux', 'ruy', 'rfx', 'rfy'], points: [P.wristR], sponge: 'handR' },
  { keys: ['lx', 'lup'], points: [P.ankleL], sponge: 'footL' },
  { keys: ['rx', 'rup'], points: [P.ankleR], sponge: 'footR' },
  { keys: [], points: [P.hipL, P.hipR], sponge: 'hip' },
]
const pick = (from: RigPose, to: RigPose, keys: (keyof RigPose)[], k: number) => { for (const key of keys) to[key] += (from[key] - to[key]) * k }

/**
 * La persona, copiada en el personaje, y dónde va cada esponja en el cuadro, todo con pulso firme.
 * Las de manos y pies van más lejos que las del personaje, pero estirarse del todo no llega al borde: para eso hay que
 * moverse, empinarse o saltar. Lo que se sale no pinta. La de la cadera sale desde ella hacia donde se mueve, en cualquier
 * dirección, y la de la cabeza va pegada a él.
 */
export class Copier {
  private target: RigPose = { ...STAND }
  private ease: RigPose = { ...STAND }
  private smooth: RigPose = { ...STAND }
  private tips: Partial<Record<Brush, { ease: Spot; at: Spot }>> = {}
  private speeds = GROUPS.map(() => 0)
  private last: { t: number; points: Point[] } | null = null
  private center: number
  /** Dónde deja la cadera al estar quieta: de ahí sale su esponja. */
  private hipRest: Spot
  /** Sitio de la cadera del personaje sin exagerar el meneo ni agacharse. */
  private hipHome = 0
  /** Ancho / alto del cuadro. */
  canvas = 1.2
  pose: RigPose = { ...STAND }
  /** Dónde está cada esponja: 0,0 = el centro del cuadro; ±1 = los bordes. */
  spots: Record<Brush, Spot> = this.place()

  constructor(base: Baseline, private cfg: DetectionConfig['figure']) {
    this.center = base.hipX
    this.hipRest = { x: 0, up: (base.ankleY - base.hipY) / base.height }
  }

  /** Dónde está el personaje a lo ancho, −1…1. */
  get hipX(): number { return onCanvas(joints(this.pose).hip, this.canvas).x }

  update(f: PoseFrame, base: Baseline): RigPose {
    const { cfg, last } = this
    const points = f.points!
    const dt = Math.min(Math.max(1, f.t - (last?.t ?? 0)), 400)
    // Si se queda en otro sitio, el centro la sigue muy despacio.
    const hipX = ((points[P.hipL].x + points[P.hipR].x) / 2) * f.aspect
    this.center += (hipX - this.center) * (1 - Math.exp(-dt / cfg.centerTauMs))
    this.target = fromBody(points, f.aspect, base, this.target)
    const want = { ...this.target, x: this.target.x + this.center / base.height }

    GROUPS.forEach(({ keys, points: ids, sponge }, i) => {
      const aim = sponge === 'hip' ? this.hipAim(f, base, dt) : sponge && this.aim(points[ids[0]], sponge.startsWith('hand'), f.aspect, hipX, base)
      const moved = last ? ids.reduce((n, id) => n + Math.hypot((points[id].x - last.points[id].x) * f.aspect, points[id].y - last.points[id].y), 0) / ids.length / base.height : Infinity
      if (moved > cfg.maxJump) { this.speeds[i] = 0; pick(want, this.ease, keys, 1); pick(want, this.smooth, keys, 1); if (sponge && aim) this.tips[sponge] = { ease: aim, at: aim }; return } // error del detector: no se arrastra
      this.speeds[i] += (moved / (dt / 1000) - this.speeds[i]) * (1 - Math.exp(-dt / cfg.speedTauMs))
      // Pulso firme: despacio se alisa más, para dibujar; deprisa, menos, para no ir con retraso. Dos veces, como en las apps de dibujo.
      const calm = clamp(1 - this.speeds[i] / cfg.calmSpeed, 0, 1)
      const k = 1 - Math.exp((-dt * 2) / (cfg.tauMs.fast + (cfg.tauMs.slow - cfg.tauMs.fast) * calm))
      pick(want, this.ease, keys, k)
      pick(this.ease, this.smooth, keys, k)
      const tip = sponge && this.tips[sponge]
      if (aim && tip) { tip.ease = toward(tip.ease, aim, k); tip.at = toward(tip.at, tip.ease, k) }
    })
    this.last = { t: f.t, points }

    const p = { ...this.smooth }
    const u = tall(this.canvas)
    // Al andar acompaña a sus esponjas.
    const half = this.canvas / 2 / u
    const gain = clamp((half * cfg.walk) / cfg.arm.side, 1, cfg.maxWalk)
    const inside = (x: number) => clamp(x * gain, -(half - 0.12), half - 0.12)
    // Bajo los hombros: así el meneo solo cuenta una vez, en la distancia de su esponja.
    this.hipHome = inside(p.x + HUMAN.trunk * Math.tan(p.lean))
    p.x = inside(p.x)
    // El meneo se exagera en la cadera; hombros y pies se quedan donde están.
    const sway = clamp(-SHOULDER.up * Math.tan(p.lean), -0.1, 0.1) * (cfg.sway - 1)
    p.x += sway
    p.lean = clamp(Math.atan2(SHOULDER.up * Math.tan(p.lean) - sway, SHOULDER.up), -0.6, 0.6)
    p.lx -= sway
    p.rx -= sway
    this.pose = p
    this.spots = this.place()
    return p
  }

  private aim(p: Point, hand: boolean, aspect: number, hipX: number, b: Baseline): Spot {
    const { arm, leg, floor, walk } = this.cfg
    const step = (this.center - hipX) / b.height
    const x = (hipX - p.x * aspect) / b.height + step * walk
    const up = (b.ankleY - p.y) / b.height
    if (hand) return { x: x / arm.side, up: (up - (b.ankleY - b.shoulderY) / b.height) / arm.up }
    return { x: x / leg.side, up: -floor + up / leg.up }
  }

  /** Cuánto se aparta la esponja de la cadera, en mitades del lado corto: el doble de meneo, casi el doble de lejos, hasta `reach`. */
  private hipAim(f: PoseFrame, b: Baseline, dt: number): Spot {
    const { gain, reach, restTauMs } = this.cfg.hip
    const pts = f.points!
    const now = sway((...ids) => ({
      x: (-ids.reduce((n, i) => n + pts[i].x, 0) / ids.length) * f.aspect / b.height,
      up: (b.ankleY - ids.reduce((n, i) => n + pts[i].y, 0) / ids.length) / b.height,
    }), (...ids) => ids.every((i) => pts[i].v >= 0.35))
    this.hipRest = toward(this.hipRest, now, 1 - Math.exp(-dt / restTauMs))
    const x = (now.x - this.hipRest.x) * gain.side
    const up = (now.up - this.hipRest.up) * gain.up
    const far = Math.hypot(x, up) || 1e-6
    const k = (reach * Math.tanh(far / reach)) / far // en curva: no se frena de golpe en un borde
    return { x: x * k, up: up * k }
  }

  private place(): Record<Brush, Spot> {
    const { spots } = joints(this.pose)
    const at = Object.fromEntries((Object.keys(spots) as Brush[]).map((b) => [b, this.tips[b]?.at ?? onCanvas(spots[b], this.canvas)])) as Record<Brush, Spot>
    const hip = this.tips.hip?.at ?? { x: 0, up: 0 }
    const home = onCanvas(joints({ ...STAND, x: this.hipHome }).hip, this.canvas)
    const short = Math.min(1, this.canvas)
    at.hip = { x: home.x + (hip.x * short) / this.canvas, up: home.up + hip.up * short }
    return at
  }
}
