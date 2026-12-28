import type { DetectionConfig } from './config'
import { P, type Baseline, type Brush, type PoseFrame, type Throw } from './types'

/** Puntos de cada pincel. En espejo, la izquierda de la persona es la izquierda de la pantalla. */
const POINTS: Record<Brush, readonly number[]> = {
  handL: [P.wristL], handR: [P.wristR], footL: [P.ankleL], footR: [P.ankleR], head: [P.nose], hip: [P.hipL, P.hipR],
}
/** De dónde sale cada brazo y cada pierna. */
const ROOTS = { handL: P.shoulderL, handR: P.shoulderR, footL: P.hipL, footR: P.hipR } as const
const BRUSHES = Object.keys(POINTS) as Brush[]
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

interface V { x: number; up: number }
type At = (...ids: number[]) => V

interface Pen {
  /** Dónde está esa parte del cuerpo ahora, y dónde descansaba antes de empezar el gesto. */
  body: V; rest: V
  /** Punta del pincel en el cuadro, y dónde estaba al descansar. */
  tip: V; restTip: V
  speed: number
  /** Pintando: último punto que dejó y cuándo. */
  down: boolean; last: V; lastT: number
  quietUntil: number
}

/**
 * Cada parte del cuerpo es un pincel. Su punta está siempre donde APUNTA esa parte: el brazo en cruz, al lado y a
 * media altura; arriba, arriba; doblado, cerca del centro. El mismo gesto pinta siempre en el mismo sitio.
 *
 * El pincel baja cuando el gesto empieza de verdad (el temblor del detector no llega a tanto, así que quieta no pinta),
 * deja un trazo seguido mientras se mueve y se levanta al parar. La fuerza solo cambia el grosor.
 */
export class BrushTracker {
  private pens: Partial<Record<Brush, Pen>> = {}
  private center: number
  private lastT = 0
  /** Dónde está el cuerpo en el cuadro: 0 = centro, ±1 = los bordes. */
  bodyX = 0

  constructor(base: Baseline, private cfg: DetectionConfig['brushes']) { this.center = base.hipX }

  /** Al perder a la persona: al volver no se pinta el salto de un sitio a otro. */
  reset(): void { this.pens = {} }

  update(f: PoseFrame, base: Baseline): Throw[] {
    const { cfg } = this
    const pts = f.points
    const dt = Math.min(Math.max(1, f.t - this.lastT), 400)
    this.lastT = f.t
    if (!pts) { this.reset(); return [] }
    // Si se queda en otro sitio, el centro la sigue muy despacio; un paso a un lado sí cuenta como lado.
    const hipX = ((pts[P.hipL].x + pts[P.hipR].x) / 2) * f.aspect
    this.center += (hipX - this.center) * (1 - Math.exp(-dt / cfg.centerTauMs))
    const at: At = (...ids) => ({
      x: (this.center - (ids.reduce((n, i) => n + pts[i].x, 0) / ids.length) * f.aspect) / base.height,
      up: (base.ankleY - ids.reduce((n, i) => n + pts[i].y, 0) / ids.length) / base.height,
    })
    this.bodyX = clamp(at(P.hipL, P.hipR).x * cfg.walk, -0.5, 0.5)
    const seen = (...ids: number[]) => ids.every((i) => pts[i].v >= cfg.minVisibility)

    const out: Throw[] = []
    for (const brush of BRUSHES) {
      const ids = POINTS[brush]
      if (!seen(...ids)) { delete this.pens[brush]; continue }
      const body = brush === 'hip' ? sway(at, seen) : brush === 'head' ? nod(at) : at(...ids)
      const { reach, base: at0, ...aim } = this.aim(brush, body, at, base)
      const pen = this.pens[brush]
      if (!pen) { this.pens[brush] = { body, rest: body, tip: aim, restTip: aim, speed: 0, down: false, last: aim, lastT: f.t, quietUntil: 0 }; continue }

      const moved = Math.hypot(body.x - pen.body.x, body.up - pen.body.up)
      if (moved > cfg.maxJump) pen.quietUntil = f.t + cfg.jumpQuietMs // error del detector, no un gesto
      pen.body = body
      if (f.t < pen.quietUntil) { Object.assign(pen, { rest: body, tip: aim, restTip: aim, speed: 0, down: false }); continue }
      pen.speed += (moved / (dt / 1000) - pen.speed) * (1 - Math.exp(-dt / cfg.speedTauMs))
      // Pulso firme: la punta sigue al cuerpo sin copiar cada temblor.
      const k = 1 - Math.exp(-dt / cfg.tipTauMs)
      pen.tip = { x: pen.tip.x + (aim.x - pen.tip.x) * k, up: pen.tip.up + (aim.up - pen.tip.up) * k }
      const power = clamp((pen.speed / cfg.strong[brush] - cfg.strongFrom) / (1 - cfg.strongFrom), 0, 1) * reach
      const leave = (from?: V) => { out.push({ brush, ...pen.tip, power, from, base: at0 }); pen.last = pen.tip; pen.lastT = f.t }

      if (pen.down) {
        if (Math.hypot(pen.tip.x - pen.last.x, pen.tip.up - pen.last.up) >= cfg.spacing) leave()
        else if (f.t - pen.lastT > cfg.liftMs) { pen.down = false; pen.rest = body; pen.restTip = pen.tip }
      } else if (Math.hypot(body.x - pen.rest.x, body.up - pen.rest.up) >= cfg.step[brush] && Math.hypot(pen.tip.x - pen.restTip.x, pen.tip.up - pen.restTip.up) >= (brush === 'hip' || brush === 'head' ? cfg.minSway : cfg.minStroke)) {
        pen.down = true
        leave(pen.restTip)
      } else {
        // Los movimientos muy lentos se van olvidando y no pintan.
        const slow = 1 - Math.exp(-dt / cfg.forgetMs)
        const drift = (a: V, b: V): V => ({ x: a.x + (b.x - a.x) * slow, up: a.up + (b.up - a.up) * slow })
        pen.rest = drift(pen.rest, body)
        pen.restTip = drift(pen.restTip, pen.tip)
      }
    }
    return out
  }

  /** Punta del pincel: 0,0 = centro del cuadro (o la altura de la cadera, para ella); ±1 = los bordes; y hacia arriba. */
  private aim(brush: Brush, p: V, at: At, base: Baseline): V & { reach: number; base?: number } {
    const { cfg } = this
    const hip = at(P.hipL, P.hipR)
    // Moverse por la sala, saltar o agacharse también mueve el pincel.
    const from = { x: this.bodyX, up: clamp((hip.up - (base.ankleY - base.hipY) / base.height) * cfg.rise, -0.6, 0.4) }
    if (brush === 'hip') return { x: from.x + p.x * cfg.sway, up: from.up, reach: 1, base: from.x }

    if (brush === 'head') return { x: from.x + p.x * cfg.nod, up: from.up, reach: 1, base: from.x }

    const root = at(ROOTS[brush])
    const foot = brush === 'footL' || brush === 'footR'
    const [x, y] = [p.x - root.x, p.up - root.up]
    const reach = clamp(Math.hypot(x, y) / (foot ? cfg.leg : cfg.arm), 0, 1)
    // Nadie sube el pie como la mano: una patada a media altura ya apunta al lado.
    const turn = foot ? clamp(Math.atan2(x, -y) * cfg.legTurn, -2.4, 2.4) : Math.atan2(x, -y)
    const dx = Math.sin(turn)
    const up = -Math.cos(turn)
    // Un arco algo cuadrado: el brazo dibuja una curva, dentro del cuadro, que se acerca a las esquinas.
    const far = (reach * cfg.far) / (dx ** 4 + up ** 4) ** 0.25
    return { x: from.x + dx * far, up: from.up + up * far, reach }
  }
}

/** La cabeza respecto a los hombros: caminar o inclinar todo el cuerpo no es mover la cabeza. */
function nod(at: At): V {
  const head = at(P.nose)
  return { x: head.x - at(P.shoulderL, P.shoulderR).x, up: head.up }
}

/** Meneo: la cadera respecto a hombros y pies. Así cuenta aunque el resto del cuerpo no se mueva del sitio. */
export function sway(at: At, seen: (...ids: number[]) => boolean): V {
  const hip = at(P.hipL, P.hipR)
  const shoulders = at(P.shoulderL, P.shoulderR).x
  // Los pies corrigen solo un poco: abrir una pierna no es menear la cadera.
  const middle = seen(P.ankleL, P.ankleR) ? shoulders + clamp((at(P.ankleL, P.ankleR).x - shoulders) / 2, -0.03, 0.03) : shoulders
  return { x: hip.x - middle, up: hip.up }
}
