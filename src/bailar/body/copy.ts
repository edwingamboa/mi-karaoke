import { HERO, joints, onCanvas, RAISED, SHOULDER, STAND, tall, UPPER, FORE, type RigPose } from '../figure'
import type { DetectionConfig } from './config'
import { P, type Baseline, type Brush, type Point, type PoseFrame } from './types'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** Largo de los brazos de una persona, en alturas. */
const HUMAN = { upper: 0.17, fore: 0.15 }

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

/** Qué parte de la postura se alisa junta, y el punto que dice lo deprisa que va. */
const GROUPS: { keys: (keyof RigPose)[]; points: number[] }[] = [
  { keys: ['x', 'rise', 'fly', 'lean', 'head'], points: [P.hipL, P.hipR, P.shoulderL, P.shoulderR, P.nose] },
  { keys: ['lux', 'luy', 'lfx', 'lfy'], points: [P.wristL] },
  { keys: ['rux', 'ruy', 'rfx', 'rfy'], points: [P.wristR] },
  { keys: ['lx', 'lup'], points: [P.ankleL] },
  { keys: ['rx', 'rup'], points: [P.ankleR] },
]
const pick = (from: RigPose, to: RigPose, keys: (keyof RigPose)[], k: number) => { for (const key of keys) to[key] += (from[key] - to[key]) * k }

/**
 * La persona, copiada en el personaje y con pulso firme. Lo que se dibuja y lo que se pinta salen de aquí.
 * Los brazos se copian tal cual; para llegar más lejos hay que moverse o empinarse, y eso se nota más que en la vida real.
 */
export class Copier {
  private target: RigPose = { ...STAND }
  private ease: RigPose = { ...STAND }
  private smooth: RigPose = { ...STAND }
  private speeds = GROUPS.map(() => 0)
  private last: { t: number; points: Point[] } | null = null
  private center: number
  /** Ancho / alto del cuadro. */
  canvas = 1.2
  pose: RigPose = { ...STAND }
  /** Dónde está cada parte del personaje en el cuadro, −1…1. */
  spots: Record<Brush, { x: number; up: number }> = this.place()

  constructor(base: Baseline, private cfg: DetectionConfig['figure']) { this.center = base.hipX }

  update(f: PoseFrame, base: Baseline): RigPose {
    const { cfg, last } = this
    const points = f.points!
    const dt = Math.min(Math.max(1, f.t - (last?.t ?? 0)), 400)
    // Si se queda en otro sitio, el centro la sigue muy despacio.
    this.center += (((points[P.hipL].x + points[P.hipR].x) / 2) * f.aspect - this.center) * (1 - Math.exp(-dt / cfg.centerTauMs))
    this.target = fromBody(points, f.aspect, base, this.target)
    const want = { ...this.target, x: this.target.x + this.center / base.height }

    GROUPS.forEach(({ keys, points: ids }, i) => {
      const moved = last ? ids.reduce((n, id) => n + Math.hypot((points[id].x - last.points[id].x) * f.aspect, points[id].y - last.points[id].y), 0) / ids.length / base.height : Infinity
      if (moved > cfg.maxJump) { this.speeds[i] = 0; pick(want, this.ease, keys, 1); pick(want, this.smooth, keys, 1); return } // error del detector: no se arrastra
      this.speeds[i] += (moved / (dt / 1000) - this.speeds[i]) * (1 - Math.exp(-dt / cfg.speedTauMs))
      // Pulso firme: despacio se alisa más, para dibujar; deprisa, menos, para no ir con retraso. Dos veces, como en las apps de dibujo.
      const calm = clamp(1 - this.speeds[i] / cfg.calmSpeed, 0, 1)
      const k = 1 - Math.exp((-dt * 2) / (cfg.tauMs.fast + (cfg.tauMs.slow - cfg.tauMs.fast) * calm))
      pick(want, this.ease, keys, k)
      pick(this.ease, this.smooth, keys, k)
    })
    this.last = { t: f.t, points }

    const p = { ...this.smooth }
    const u = tall(this.canvas)
    // Un paso de `walk` alturas lleva la mano estirada hasta el borde, mida lo que mida el cuadro.
    const half = this.canvas / 2 / u
    const gain = clamp((half - SHOULDER.half - UPPER - FORE) / cfg.walk, 1, cfg.maxWalk)
    p.x = clamp(p.x * gain, -(half - 0.12), half - 0.12)
    const above = Math.max(0, HERO.floor / u - RAISED)
    const { from, to, maxGain } = cfg.tiptoe
    p.fly = clamp((p.rise - from) * Math.min(above / (to - from), maxGain), 0, above)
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

  private place(): Record<Brush, { x: number; up: number }> {
    const { spots } = joints(this.pose)
    return Object.fromEntries((Object.keys(spots) as Brush[]).map((b) => [b, onCanvas(spots[b], this.canvas)])) as Record<Brush, { x: number; up: number }>
  }
}
