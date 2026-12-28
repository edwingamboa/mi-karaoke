import type { DetectionConfig } from './config'
import { P, type Baseline, type Brush, type PoseFrame, type Sponge, type Throw } from './types'

/** Puntos de cada esponja. En espejo, la izquierda de la persona es la izquierda de la pantalla. */
const POINTS: Record<Brush, readonly number[]> = {
  handL: [P.wristL], handR: [P.wristR], footL: [P.ankleL], footR: [P.ankleR], head: [P.nose], hip: [P.hipL, P.hipR],
}
const SHOULDERS = { handL: P.shoulderL, handR: P.shoulderR } as const
const BRUSHES = Object.keys(POINTS) as Brush[]
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

interface V { x: number; up: number }
type At = (...ids: number[]) => V
const far = (a: V, b: V) => Math.hypot(a.x - b.x, a.up - b.up)

interface Pen {
  /** Dónde está esa parte del cuerpo, y dónde descansaba antes de empezar el gesto. */
  body: V; rest: V
  /** Esponja en el cuadro, y dónde estaba al descansar. */
  tip: V; restTip: V
  /** Paso intermedio del pulso: suavizar dos veces quita el temblor y respeta la forma, como en las apps de dibujo. */
  ease: V
  speed: number
  /** Apoyada en el vidrio: último punto que dejó y cuándo. */
  down: boolean; last: V; lastT: number
  quietUntil: number
  /** Manos. Desde cuándo descansa; desde cuándo salió del descanso; y dónde se quedó quieta. */
  restSince: number | null; leftAt: number | null; still: { at: V; t: number }
  /** Va hacia su sitio de descanso: no se pinta hasta saber si solo estaba bajando el brazo. */
  held: { since: number; throws: Throw[] } | null
}

/**
 * Cada parte del cuerpo lleva una esponja sobre un vidrio, y pinta justo donde está: el personaje la lleva ahí mismo.
 *
 * Manos: el brazo estirado llega a las esquinas. La esponja se levanta al bajar el brazo y
 * se vuelve a apoyar al parar un instante, o al rato de moverse: así se puede empezar otra letra en otro sitio.
 * Pies, cadera y cabeza: se apoyan cuando el gesto empieza de verdad y se levantan al parar.
 */
export class BrushTracker {
  private pens: Partial<Record<Brush, Pen>> = {}
  private center: number
  private lastT = 0
  /** Ancho / alto del cuadro. */
  canvas = 1.2
  /** Dónde está el cuerpo en el cuadro: 0 = centro, ±1 = los bordes. */
  bodyX = 0
  /** Dónde está cada esponja ahora. null = no se ve, o es una mano que cuelga. */
  sponges: Record<Brush, Sponge | null> = { handL: null, handR: null, footL: null, footR: null, head: null, hip: null }

  constructor(base: Baseline, private cfg: DetectionConfig['brushes']) { this.center = base.hipX }

  /** Al perder a la persona: al volver no se pinta el salto de un sitio a otro. */
  reset(): void {
    this.pens = {}
    for (const b of BRUSHES) this.sponges[b] = null
  }

  update(f: PoseFrame, base: Baseline): Throw[] {
    const { cfg } = this
    const pts = f.points
    const dt = Math.min(Math.max(1, f.t - this.lastT), 400)
    this.lastT = f.t
    if (!pts) { this.reset(); return [] }
    // Si se queda en otro sitio, el centro la sigue muy despacio; un paso a un lado sí mueve las esponjas.
    const hipX = ((pts[P.hipL].x + pts[P.hipR].x) / 2) * f.aspect
    this.center += (hipX - this.center) * (1 - Math.exp(-dt / cfg.centerTauMs))
    const at: At = (...ids) => ({
      x: (this.center - (ids.reduce((n, i) => n + pts[i].x, 0) / ids.length) * f.aspect) / base.height,
      up: (base.ankleY - ids.reduce((n, i) => n + pts[i].y, 0) / ids.length) / base.height,
    })
    const seen = (...ids: number[]) => ids.every((i) => pts[i].v >= cfg.minVisibility)
    this.bodyX = clamp(at(P.hipL, P.hipR).x * cfg.walk, -0.5, 0.5)

    const out: Throw[] = []
    for (const brush of BRUSHES) {
      const ids = POINTS[brush]
      if (!seen(...ids)) { delete this.pens[brush]; this.sponges[brush] = null; continue }
      const hand = brush === 'handL' || brush === 'handR'
      const body = brush === 'hip' ? sway(at, seen) : brush === 'head' ? nod(at) : at(...ids)
      const aim = this.aim(brush, body, at, base)
      const pen = this.pens[brush]
      if (!pen) {
        this.pens[brush] = { body, rest: body, tip: aim, restTip: aim, ease: aim, speed: 0, down: false, last: aim, lastT: f.t, quietUntil: 0, restSince: null, leftAt: null, still: { at: body, t: f.t }, held: null }
        continue
      }

      const moved = far(body, pen.body)
      const before = pen.body
      if (moved > cfg.maxJump) pen.quietUntil = f.t + cfg.jumpQuietMs // error del detector, no un gesto
      pen.body = body
      if (f.t < pen.quietUntil) { Object.assign(pen, { rest: body, tip: aim, restTip: aim, ease: aim, speed: 0, down: false, held: null }); continue }
      pen.speed += (moved / (dt / 1000) - pen.speed) * (1 - Math.exp(-dt / cfg.speedTauMs))
      // Pulso firme: despacio se alisa más, para dibujar; deprisa, menos, para no ir con retraso.
      const calm = clamp(1 - pen.speed / cfg.calmSpeed, 0, 1)
      const k = 1 - Math.exp((-dt * 2) / (cfg.tipTauMs.fast + (cfg.tipTauMs.slow - cfg.tipTauMs.fast) * calm))
      pen.ease = { x: pen.ease.x + (aim.x - pen.ease.x) * k, up: pen.ease.up + (aim.up - pen.ease.up) * k }
      pen.tip = { x: pen.tip.x + (pen.ease.x - pen.tip.x) * k, up: pen.tip.up + (pen.ease.up - pen.tip.up) * k }

      const power = clamp((pen.speed / cfg.strong[brush] - cfg.strongFrom) / (1 - cfg.strongFrom), 0, 1)
      const leave = (from?: V): Throw => { const t = { brush, ...pen.tip, power, from }; pen.last = pen.tip; pen.lastT = f.t; return t }

      if (hand) {
        const [shoulder, hip] = [at(SHOULDERS[brush]), at(P.hipL, P.hipR)]
        const home = { x: shoulder.x * 1.3, up: hip.up }
        const drop = (far(before, home) - far(body, home)) / (dt / 1000)
        this.hand(pen, f.t, body, shoulder, hip, drop, leave, out)
      }
      else this.limb(pen, brush, f.t, dt, leave, out)
      const hanging = hand && pen.restSince !== null && !pen.down && this.hangs(body, at(SHOULDERS[brush as 'handL']), at(P.hipL, P.hipR))
      this.sponges[brush] = hanging ? null : { ...pen.tip, down: pen.down }
    }
    return out
  }

  /** El brazo cuelga junto al cuerpo. */
  private hangs(p: V, shoulder: V, hip: V): boolean { return p.up < hip.up + this.cfg.hang.up && Math.abs(p.x - shoulder.x) < this.cfg.hang.side }

  private hand(pen: Pen, t: number, p: V, shoulder: V, hip: V, drop: number, leave: (from?: V) => Throw, out: Throw[]): void {
    const { cfg } = this
    const resting = this.hangs(p, shoulder, hip)
    pen.restSince = resting ? (pen.restSince ?? t) : null
    if (far(pen.still.at, p) > cfg.touch.radius) pen.still = { at: p, t }

    if (pen.restSince !== null && t - pen.restSince >= cfg.restMs) { pen.down = false; pen.held = null; pen.leftAt = null; return } // la bajada no se pinta
    if (!pen.down) {
      if (resting) return
      pen.leftAt ??= t
      if (t - pen.still.t < cfg.touch.stillMs && t - pen.leftAt < cfg.touch.afterMs) return
      pen.down = true
      pen.last = pen.tip
      pen.lastT = -Infinity
    }
    if (far(pen.tip, pen.last) >= cfg.spacing) {
      const from = t - pen.lastT > cfg.liftMs ? pen.last : undefined
      const next = leave(from)
      if (!pen.held && drop > (p.up < hip.up + cfg.drop.near ? cfg.drop.nearSpeed : cfg.drop.speed)) pen.held = { since: t, throws: [] }
      if (pen.held) pen.held.throws.push(next)
      else out.push(next)
    }
    // No bajaba a descansar: lo guardado se pinta.
    if (pen.held && !resting && (drop < cfg.drop.nearSpeed / 2 || t - pen.held.since > cfg.holdMs)) { out.push(...pen.held.throws); pen.held = null }
  }

  private limb(pen: Pen, brush: Brush, t: number, dt: number, leave: (from?: V) => Throw, out: Throw[]): void {
    const { cfg } = this
    if (pen.down) {
      if (far(pen.tip, pen.last) >= cfg.spacing) out.push(leave())
      else if (t - pen.lastT > cfg.liftMs) { pen.down = false; pen.rest = pen.body; pen.restTip = pen.tip }
    } else if (far(pen.body, pen.rest) >= cfg.step[brush as keyof typeof cfg.step] && far(pen.tip, pen.restTip) >= cfg.minStroke) {
      pen.down = true
      out.push(leave(pen.restTip))
    } else {
      // Los movimientos muy lentos se van olvidando y no pintan.
      const slow = 1 - Math.exp(-dt / cfg.forgetMs)
      const drift = (a: V, b: V): V => ({ x: a.x + (b.x - a.x) * slow, up: a.up + (b.up - a.up) * slow })
      pen.rest = drift(pen.rest, pen.body)
      pen.restTip = drift(pen.restTip, pen.tip)
    }
  }

  /** Sitio de la esponja: 0,0 = centro del cuadro (o la altura de la cadera o la cabeza del personaje, para ellas); ±1 = los bordes; y hacia arriba. */
  private aim(brush: Brush, p: V, at: At, base: Baseline): V {
    const { cfg } = this
    // En un cuadro angosto los bordes quedan más cerca: así una letra sale casi igual de ancha.
    const wide = clamp(this.canvas / cfg.square, cfg.narrow, 1)
    const soft = (v: number) => { const [a, room] = [Math.abs(v), cfg.edge - cfg.near]; return a <= cfg.near ? v : Math.sign(v) * (cfg.near + room * (1 - Math.exp((cfg.near - a) / room))) }
    const inside = (x: number, up: number): V => ({ x: soft(x), up: soft(up) })
    if (brush === 'handL' || brush === 'handR') return inside(p.x / (cfg.arm.side * wide), (p.up - (base.ankleY - base.shoulderY) / base.height) / cfg.arm.up)
    if (brush === 'footL' || brush === 'footR') return inside(p.x / (cfg.leg.side * wide), -cfg.floor + p.up / cfg.leg.up)
    const rise = clamp((at(P.hipL, P.hipR).up - (base.ankleY - base.hipY) / base.height) * cfg.rise, -0.3, 0.5)
    if (brush === 'hip') return { x: this.bodyX + clamp(p.x * cfg.sway, -0.45, 0.45), up: rise }
    const neck = (base.shoulderY - base.noseY) / base.height
    return { x: clamp(at(P.shoulderL, P.shoulderR).x, -0.5, 0.5) + clamp(p.x * cfg.nod, -0.35, 0.35), up: rise + clamp((p.up - neck) * cfg.nod, -0.25, 0.25) }
  }
}

/** La cabeza respecto a los hombros: caminar o inclinar todo el cuerpo no es mover la cabeza. */
function nod(at: At): V {
  const [head, shoulders] = [at(P.nose), at(P.shoulderL, P.shoulderR)]
  return { x: head.x - shoulders.x, up: head.up - shoulders.up }
}

/** Meneo: la cadera respecto a hombros y pies. Así cuenta aunque el resto del cuerpo no se mueva del sitio. */
export function sway(at: At, seen: (...ids: number[]) => boolean): V {
  const hip = at(P.hipL, P.hipR)
  const shoulders = at(P.shoulderL, P.shoulderR).x
  // Los pies corrigen solo un poco: abrir una pierna no es menear la cadera.
  const middle = seen(P.ankleL, P.ankleR) ? shoulders + clamp((at(P.ankleL, P.ankleR).x - shoulders) / 2, -0.03, 0.03) : shoulders
  return { x: hip.x - middle, up: hip.up }
}
