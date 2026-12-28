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

/**
 * Convierte movimiento en lanzamientos de luz: uno cada vez que una parte del cuerpo se aleja lo bastante
 * de donde lanzó la última vez. El temblor del detector no llega a esa distancia, así que estar quieta no pinta.
 *
 * La luz sale en la dirección en que APUNTA esa parte, desde el centro del cuadro: el brazo en cruz pinta el
 * lado, a media altura; arriba, arriba; colgando, abajo. Cuanto más estirada y más rápida, más lejos llega;
 * y los gestos fuertes pintan más grueso.
 */
export class BrushTracker {
  private from: Partial<Record<Brush, V & { t: number; quietUntil?: number }>> = {}
  private center: number
  private lastT = 0

  constructor(base: Baseline, private cfg: DetectionConfig['brushes']) { this.center = base.hipX }

  /** Al perder a la persona: al volver no se pinta el salto de un sitio a otro. */
  reset(): void { this.from = {} }

  update(f: PoseFrame, base: Baseline): Throw[] {
    const pts = f.points
    const dt = Math.min(Math.max(0, f.t - this.lastT), 400)
    this.lastT = f.t
    if (!pts) { this.reset(); return [] }
    // Si se queda en otro sitio, el centro la sigue muy despacio; un paso a un lado sí cuenta como lado.
    const hipX = ((pts[P.hipL].x + pts[P.hipR].x) / 2) * f.aspect
    this.center += (hipX - this.center) * (1 - Math.exp(-dt / this.cfg.centerTauMs))
    const at = (...ids: number[]): V => ({
      x: (this.center - (ids.reduce((n, i) => n + pts[i].x, 0) / ids.length) * f.aspect) / base.height,
      up: (base.ankleY - ids.reduce((n, i) => n + pts[i].y, 0) / ids.length) / base.height,
    })
    const seen = (...ids: number[]) => ids.every((i) => pts[i].v >= this.cfg.minVisibility)

    const out: Throw[] = []
    for (const brush of BRUSHES) {
      const ids = POINTS[brush]
      if (!seen(...ids)) { delete this.from[brush]; continue }
      const spot = at(...ids)
      const p = brush === 'hip' ? this.sway(spot, at, seen) : spot
      const a = this.from[brush]
      if (!a) { this.from[brush] = { ...p, t: f.t }; continue }
      if (a.quietUntil && f.t < a.quietUntil) { a.x = p.x; a.up = p.up; a.t = f.t; continue }
      const d = Math.hypot(p.x - a.x, p.up - a.up)
      if (d > this.cfg.maxJump) { this.from[brush] = { ...p, t: f.t, quietUntil: f.t + this.cfg.jumpQuietMs }; continue }
      if (d < this.cfg.step[brush]) {
        const k = 1 - Math.exp(-dt / this.cfg.forgetMs)
        a.x += (p.x - a.x) * k
        a.up += (p.up - a.up) * k
        continue
      }
      const speed = d / Math.max(0.03, Math.min(f.t - a.t, 500) / 1000)
      out.push({ brush, ...this.aim(brush, p, speed, at, base) })
      this.from[brush] = { ...p, t: f.t }
    }
    return out
  }

  /** Meneo: la cadera respecto a hombros y pies. Así cuenta aunque el resto del cuerpo no se mueva del sitio. */
  private sway(hip: V, at: (...ids: number[]) => V, seen: (...ids: number[]) => boolean): V {
    const shoulders = at(P.shoulderL, P.shoulderR).x
    const middle = seen(P.ankleL, P.ankleR) ? (shoulders + at(P.ankleL, P.ankleR).x) / 2 : shoulders
    return { x: hip.x - middle, up: hip.up }
  }

  /** Dónde cae la luz: 0,0 = centro del cuadro; ±1 = los bordes; y hacia arriba. */
  private aim(brush: Brush, p: V, speed: number, at: (...ids: number[]) => V, base: Baseline): V & { power: number } {
    const { cfg } = this
    const hip = at(P.hipL, P.hipR)
    // Moverse por la sala, saltar o agacharse también mueve de dónde sale la luz.
    const from = { x: clamp(hip.x * cfg.walk, -0.5, 0.5), up: clamp((hip.up - (base.ankleY - base.hipY) / base.height) * cfg.rise, -0.6, 0.4) }
    const force = clamp((speed / cfg.strong[brush] - cfg.strongFrom) / (1 - cfg.strongFrom), 0, 1)
    if (brush === 'hip') return { x: from.x + p.x * cfg.sway, up: from.up, power: force }

    let dx: number
    let up: number
    let reach = 1
    if (brush === 'head') {
      // La cabeza apenas se inclina: se exagera su ángulo.
      const turn = clamp(Math.atan2(p.x - hip.x, p.up - hip.up) * cfg.headTurn, -2, 2)
      dx = Math.sin(turn); up = Math.cos(turn)
    } else {
      const root = at(ROOTS[brush])
      const foot = brush === 'footL' || brush === 'footR'
      const [x, y] = [p.x - root.x, p.up - root.up]
      reach = clamp(Math.hypot(x, y) / (foot ? cfg.leg : cfg.arm), 0.35, 1)
      // Nadie sube el pie como la mano: una patada a media altura ya apunta al lado.
      const turn = foot ? clamp(Math.atan2(x, -y) * cfg.legTurn, -2.4, 2.4) : Math.atan2(x, -y)
      dx = Math.sin(turn); up = -Math.cos(turn)
    }
    // Se mide hacia los bordes de un cuadrado: en diagonal se llega a las esquinas.
    const power = (reach * (cfg.near + (1 - cfg.near) * clamp(speed / cfg.fullSpeed, 0, 1)) * cfg.far) / Math.max(Math.abs(dx), Math.abs(up))
    return { x: from.x + dx * power, up: from.up + up * power, power: force * reach }
  }
}
