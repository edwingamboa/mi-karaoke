import Phaser from 'phaser'
import { CLIPS, STAND, follow, type Clip, type RigPose } from './pose'

/* Proporciones del panda, en fracciones de su altura total. */
const LEG = 0.325
const BONE = 0.153
const SHOULDER = { up: 0.2, half: 0.095 }
const ARM = 0.145
const HEAD_UP = 0.155
const FUR = 0x7a2e63
const INK = 0x2b1030
const PAW = 0x9c4480
/** Filo de neón, para que las patas oscuras se vean sobre el fondo negro. */
const GLOW = 0x0fa9b8

interface V { x: number; y: number }

/** Panda rojo articulado. El origen del contenedor es el suelo, entre los pies. */
export class PandaRig extends Phaser.GameObjects.Container {
  pose: RigPose = { ...STAND }
  /** Postura en vivo (la de la persona). Si es null se reproduce `clip`. */
  target: RigPose | null = null
  clip: Clip = 'idle'
  happy = false
  private t = Math.random() * 3
  private tailAngle = 0
  /** Manos, en coordenadas del contenedor: de ahí salen las chispas. */
  readonly hands: [V, V] = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
  private back: Phaser.GameObjects.Graphics
  private front: Phaser.GameObjects.Graphics
  private torso: Phaser.GameObjects.Image
  private headImg: Phaser.GameObjects.Image
  private tail: Phaser.GameObjects.Image
  private shadow: Phaser.GameObjects.Ellipse

  constructor(scene: Phaser.Scene, public size: number) {
    super(scene)
    this.shadow = scene.add.ellipse(0, 0, 10, 10, 0x000000, 0.45)
    this.tail = scene.add.image(0, 0, 'tail').setOrigin(0.42, 0.96)
    this.back = scene.add.graphics()
    this.torso = scene.add.image(0, 0, 'torso').setOrigin(0.5, 0.86)
    this.headImg = scene.add.image(0, 0, 'head').setOrigin(0.5, 0.85)
    this.front = scene.add.graphics()
    this.add([this.shadow, this.tail, this.back, this.torso, this.headImg, this.front])
    scene.add.existing(this)
  }

  play(clip: Clip): this { if (this.clip !== clip) { this.clip = clip; this.t = 0 } this.target = null; return this }

  step(dtMs: number): void {
    this.t += dtMs / 1000
    follow(this.pose, this.target ?? CLIPS[this.clip](this.t), dtMs, this.target ? 45 : 70)
    this.draw(dtMs)
  }

  private draw(dtMs: number): void {
    const u = this.size
    const p = this.pose
    const cx = p.x * u * 0.9
    // Al saltar sube todo; al agacharse solo baja la cadera, los pies se quedan.
    const hipH = p.rise >= 0 ? LEG + p.rise * 1.1 : Math.max(0.12, LEG + p.rise * 0.75)
    const hip: V = { x: cx, y: -hipH * u }
    const cos = Math.cos(p.lean)
    const sin = Math.sin(p.lean)
    /** Punto relativo a la cadera, girado con el tronco. */
    const body = (x: number, up: number): V => ({ x: hip.x + (x * cos + up * sin) * u, y: hip.y + (x * sin - up * cos) * u })

    this.back.clear()
    this.front.clear()
    const air = Math.min(p.lup, p.rup)
    this.shadow.setPosition(cx, 0).setSize(0.42 * u * (1 - air), 0.07 * u * (1 - air))

    for (const [side, fx, up] of [[-1, p.lx, p.lup], [1, p.rx, p.rup]] as const) {
      const a: V = { x: hip.x + side * 0.055 * u, y: hip.y }
      const foot: V = { x: hip.x + fx * u * 0.95, y: -(0.03 + up * 1.1) * u }
      const knee = this.bend(a, foot, BONE * u, side)
      this.limb(this.back, [a, knee, foot], 0.085 * u, FUR)
      this.paw(this.back, { x: foot.x + side * 0.018 * u, y: foot.y }, 0.056 * u, 0.04 * u)
    }

    const w = 0.27 * u
    this.torso.setPosition(hip.x, hip.y + 0.02 * u).setRotation(p.lean).setDisplaySize(w, w * 1.25)

    // La cola se mece con retraso: da vida sin animarla a mano.
    this.tailAngle += (1.15 - p.lean * 1.5 + 0.18 * Math.sin(this.t * 2.2) - this.tailAngle) * (1 - Math.exp(-dtMs / 160))
    this.tail.setPosition(hip.x + 0.05 * u, hip.y + 0.01 * u).setRotation(this.tailAngle).setDisplaySize(0.17 * u, 0.38 * u)

    const neck = body(0, SHOULDER.up)
    this.headImg.setTexture(this.happy ? 'headHappy' : 'head')
      .setPosition(neck.x, neck.y - (HEAD_UP - 0.135) * u).setRotation(p.lean * 0.6 + p.head).setDisplaySize(0.48 * u, 0.4 * u)

    for (const [side, ux, uy, fx, fy] of [[-1, p.lux, p.luy, p.lfx, p.lfy], [1, p.rux, p.ruy, p.rfx, p.rfy]] as const) {
      const s = body(side * SHOULDER.half, SHOULDER.up - 0.02)
      const e = { x: s.x + ux * ARM * u, y: s.y + uy * ARM * u }
      const hnd = { x: e.x + fx * ARM * u, y: e.y + fy * ARM * u }
      this.hands[side < 0 ? 0 : 1] = hnd
      this.limb(this.front, [s, e, hnd], 0.07 * u, FUR)
      this.paw(this.front, hnd, 0.047 * u, 0.047 * u)
    }
  }

  private bend(a: V, b: V, len: number, side: number): V {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const d = Math.min(Math.hypot(dx, dy) || 1, len * 2)
    const out = Math.sqrt(Math.max(0, len * len - (d / 2) ** 2))
    return { x: (a.x + b.x) / 2 + side * (Math.abs(dy) / d) * out, y: (a.y + b.y) / 2 - side * (dx / d) * out }
  }

  private limb(g: Phaser.GameObjects.Graphics, pts: V[], w: number, color: number): void {
    const u = this.size
    for (const [width, c] of [[w + 0.032 * u, GLOW], [w + 0.02 * u, INK], [w, color]] as const) {
      g.lineStyle(width, c, 1).fillStyle(c, 1)
      for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y)
      for (const q of pts) g.fillCircle(q.x, q.y, width / 2)
    }
  }

  private paw(g: Phaser.GameObjects.Graphics, c: V, rx: number, ry: number): void {
    const o = 0.01 * this.size
    g.fillStyle(GLOW, 1).fillEllipse(c.x, c.y, (rx + o * 1.6) * 2, (ry + o * 1.6) * 2)
    g.fillStyle(INK, 1).fillEllipse(c.x, c.y, (rx + o) * 2, (ry + o) * 2)
    g.fillStyle(PAW, 1).fillEllipse(c.x, c.y, rx * 2, ry * 2)
  }
}
