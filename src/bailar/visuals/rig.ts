import Phaser from 'phaser'
import type { Brush } from '../body/types'
import { makeOutfit, paintPattern, shade, toNumber, type Outfit, type Style } from './outfit'
import { CLIPS, STAND, follow, type Clip, type RigPose } from './pose'

/* Proporciones del panda, en fracciones de su altura total. */
const LEG = 0.325
const BONE = 0.156
const HIP = { half: 0.062, up: 0.01 }
const SHOULDER = { half: 0.088, up: 0.175 }
const UPPER = 0.145
const FORE = 0.14
/** Grosor (radio) al principio, en la articulación y al final. */
const ARM_R = [0.05, 0.041, 0.034] as const
const LEG_R = [0.066, 0.052, 0.04] as const
/** Los brazos levantados se abren lo justo para no tapar la cara. */
const RAISED_SPREAD = 0.8

const COAT = 0xff6a3d
const INK = 0x2b1030
/** Filo de neón, para que las patas oscuras se vean sobre el fondo negro. */
const GLOW = 0x0fa9b8
const STEPS = 18

/** Prendas con textura: puños y tobilleras, gorro y falda. */
const CUFF = 0.105
const HAT = { w: 0.3, h: 0.24 }
const SKIRT = { w: 0.36, h: 0.17 }
const SIDES = { '-1': { hand: 'handL', foot: 'footL' }, 1: { hand: 'handR', foot: 'footR' } } as const
let rigs = 0

interface V { x: number; y: number }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const between = (a: V, b: V, k: number): V => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) })

/** Panda rojo articulado. El origen del contenedor es el suelo, entre los pies. */
export class PandaRig extends Phaser.GameObjects.Container {
  pose: RigPose = { ...STAND }
  /** Postura en vivo (la de la persona). Si es null se reproduce `clip`. */
  target: RigPose | null = null
  clip: Clip = 'idle'
  happy = false
  /** De dónde sale la luz de cada parte, en coordenadas del contenedor. */
  readonly spots: Record<Brush, V> = { handL: { x: 0, y: 0 }, handR: { x: 0, y: 0 }, footL: { x: 0, y: 0 }, footR: { x: 0, y: 0 }, head: { x: 0, y: 0 }, hip: { x: 0, y: 0 } }
  private outfit = makeOutfit('neon')
  private clothes: Record<Brush, Phaser.GameObjects.Image>
  private id = ++rigs
  private t = Math.random() * 3
  private tailAngle = 0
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
    const cloth = (b: Brush) => scene.add.image(0, 0, this.cloth(b))
    this.wear(this.outfit)
    this.clothes = { handL: cloth('handL'), handR: cloth('handR'), footL: cloth('footL'), footR: cloth('footR'), head: cloth('head').setOrigin(0.5, 0.92), hip: cloth('hip').setOrigin(0.5, 0.3) }
    const c = this.clothes
    this.add([this.shadow, this.tail, this.back, c.footL, c.footR, this.torso, c.hip, this.front, c.handL, c.handR, this.headImg, c.head])
    scene.add.existing(this)
  }

  private cloth(b: Brush): string { return `cloth-${this.id}-${b}` }

  /** Se pone la ropa: cada prenda lleva el color y el patrón de la luz que lanza esa parte. */
  wear(outfit: Outfit): void {
    this.outfit = outfit
    for (const b of Object.keys(outfit) as Brush[]) {
      const [w, h] = b === 'head' ? [180, 144] : b === 'hip' ? [216, 102] : [72, 72]
      const key = this.cloth(b)
      const tex = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.CanvasTexture) : this.scene.textures.createCanvas(key, w, h)!
      sew(tex.getContext(), w, h, b, outfit[b])
      tex.refresh()
    }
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
    const hipH = p.rise >= 0 ? LEG + p.rise * 1.1 : Math.max(0.13, LEG + p.rise * 0.75)
    const hip: V = { x: cx, y: -hipH * u }
    const cos = Math.cos(p.lean)
    const sin = Math.sin(p.lean)
    /** Punto relativo a la cadera, girado con el tronco: hombros y caderas van pegados a él. */
    const body = (x: number, up: number): V => ({ x: hip.x + (x * cos + up * sin) * u, y: hip.y + (x * sin - up * cos) * u })
    // El tronco se encoge un poco al agacharse y se estira al saltar.
    const stretch = Phaser.Math.Clamp(1 + p.rise * 0.45, 0.9, 1.07)

    this.back.clear()
    this.front.clear()
    const air = Math.min(p.lup, p.rup)
    this.shadow.setPosition(cx, 0).setSize(0.42 * u * (1 - air), 0.07 * u * (1 - air))

    for (const [side, fx, up] of [[-1, p.lx, p.lup], [1, p.rx, p.rup]] as const) {
      const a = body(side * HIP.half, HIP.up)
      const ankle = { x: hip.x + fx * u * 0.95, y: -(0.045 + up * 1.1) * u }
      const knee = this.bend(a, ankle, BONE * u, side)
      const b = SIDES[side].foot
      const color = toNumber(this.outfit[b].color)
      this.limb(this.back, a, knee, ankle, LEG_R, 0.42, color)
      this.foot(ankle, side, Math.min(1, up * 5), color)
      this.clothes[b].setPosition(ankle.x, ankle.y - 0.028 * u).setDisplaySize(CUFF * u, CUFF * u)
      this.spots[b] = ankle
    }

    this.torso.setPosition(hip.x, hip.y + 0.03 * u).setRotation(p.lean).setDisplaySize((0.285 * u) / Math.sqrt(stretch), 0.33 * u * stretch)

    this.clothes.hip.setPosition(hip.x, hip.y - 0.035 * u).setRotation(p.lean).setDisplaySize(SKIRT.w * u, SKIRT.h * u)
    this.spots.hip = hip

    // La cola se mece con retraso: da vida sin animarla a mano.
    this.tailAngle += (1.15 - p.lean * 1.5 + 0.18 * Math.sin(this.t * 2.2) - this.tailAngle) * (1 - Math.exp(-dtMs / 160))
    this.tail.setPosition(hip.x + 0.05 * u, hip.y + 0.01 * u).setRotation(this.tailAngle).setDisplaySize(0.17 * u, 0.38 * u)

    const neck = body(0, (SHOULDER.up + 0.025) * stretch)
    this.headImg.setTexture(this.happy ? 'headHappy' : 'head')
      .setPosition(neck.x, neck.y - 0.02 * u).setRotation(p.lean * 0.6 + p.head).setDisplaySize(0.48 * u, 0.4 * u)
    const turn = this.headImg.rotation
    const top = { x: this.headImg.x + Math.sin(turn) * 0.255 * u, y: this.headImg.y - Math.cos(turn) * 0.255 * u }
    this.clothes.head.setPosition(top.x, top.y).setRotation(turn).setDisplaySize(HAT.w * u, HAT.h * u)
    this.spots.head = top

    for (const [side, ux, uy, fx, fy] of [[-1, p.lux, p.luy, p.lfx, p.lfy], [1, p.rux, p.ruy, p.rfx, p.rfy]] as const) {
      const s = body(side * SHOULDER.half, SHOULDER.up * stretch)
      const [upper, fore] = this.armAngles(side, ux, uy, fx, fy)
      const e = { x: s.x + upper.x * UPPER * u, y: s.y + upper.y * UPPER * u }
      const wrist = { x: e.x + fore.x * FORE * u, y: e.y + fore.y * FORE * u }
      const b = SIDES[side].hand
      const color = toNumber(this.outfit[b].color)
      this.limb(this.front, s, e, wrist, ARM_R, 0.5, color)
      this.hand(wrist, fore, side, color, toNumber(shade(this.outfit[b].color, 0.6)))
      this.clothes[b].setPosition(lerp(e.x, wrist.x, 0.8), lerp(e.y, wrist.y, 0.8)).setDisplaySize(CUFF * u, CUFF * u)
      this.spots[b] = wrist
    }
  }

  /** Límites del hombro y del codo: ni la cara tapada ni el codo plegado del todo o al revés. */
  private armAngles(side: number, ux: number, uy: number, fx: number, fy: number): [V, V] {
    const long = (x: number, y: number) => Phaser.Math.Clamp(Math.hypot(x, y), 0.75, 1)
    const lu = long(ux, uy)
    const lf = long(fx, fy)
    let up = Math.atan2(uy, ux * side) // 0 = hacia fuera, −90° = arriba, 90° = abajo
    const highest = -Math.atan2(1, RAISED_SPREAD)
    up = Math.max(up, highest)
    let bend = Phaser.Math.Angle.Wrap(Math.atan2(fy, fx * side) - up)
    bend = Phaser.Math.Clamp(bend, -2.35, 2.35)
    let f = up + bend
    // Antebrazo levantado: vertical o hacia fuera, nunca cruzando la cara.
    if (up < 0 && Math.sin(f) < 0 && Math.cos(f) < 0.05) f = -Math.PI / 2 + 0.05
    return [{ x: side * Math.cos(up) * lu, y: Math.sin(up) * lu }, { x: side * Math.cos(f) * lf, y: Math.sin(f) * lf }]
  }

  /** Rodilla: dos huesos iguales que siempre doblan hacia fuera. */
  private bend(a: V, b: V, len: number, side: number): V {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const d = Math.min(Math.hypot(dx, dy) || 1, len * 2)
    const out = Math.sqrt(Math.max(0, len * len - (d / 2) ** 2))
    return { x: (a.x + b.x) / 2 + side * (Math.abs(dy) / d) * out, y: (a.y + b.y) / 2 - side * (dx / d) * out }
  }

  /**
   * Extremidad de una pieza: curva suave en la articulación, más gruesa en el nacimiento.
   * Empieza del color del cuerpo y sin contorno, para que nazca del tronco, y acaba en manga o media.
   */
  private limb(g: Phaser.GameObjects.Graphics, a: V, joint: V, b: V, r: readonly [number, number, number], sock: number, sleeve: number): void {
    const u = this.size
    const p1 = between(a, joint, 0.5)
    const p2 = between(joint, b, 0.5)
    const at = (k: number): V => {
      if (k < 0.25) return between(a, p1, k / 0.25)
      if (k > 0.75) return between(p2, b, (k - 0.75) / 0.25)
      const q = (k - 0.25) / 0.5
      return between(between(p1, joint, q), between(joint, p2, q), q)
    }
    const radius = (k: number) => (k < 0.5 ? lerp(r[0], r[1], k * 2) : lerp(r[1], r[2], k * 2 - 1))
    for (const [extra, color] of [[0.0165, GLOW], [0.0105, INK], [0, COAT]] as const) {
      for (let i = 0; i <= STEPS; i++) {
        const k = i / STEPS
        if (extra && k < 0.2) continue
        const c = at(k)
        g.fillStyle(!extra && k >= sock ? sleeve : color, 1).fillCircle(c.x, c.y, (radius(k) + extra) * u)
      }
    }
  }

  private blob(g: Phaser.GameObjects.Graphics, parts: [V, number][], color: number): void {
    const u = this.size
    for (const [extra, c] of [[0.0165, GLOW], [0.0105, INK], [0, color]] as const) {
      g.fillStyle(c, 1)
      for (const [q, r] of parts) g.fillCircle(q.x, q.y, (r + extra) * u)
    }
  }

  /** Mano: palma, tres deditos y pulgar, girados con el antebrazo. */
  private hand(w: V, dir: V, side: number, glove: number, pad: number): void {
    const u = this.size
    const len = Math.hypot(dir.x, dir.y) || 1
    const d = { x: dir.x / len, y: dir.y / len }
    const n = { x: -d.y, y: d.x }
    const at = (along: number, across: number): V => ({ x: w.x + (d.x * along + n.x * across) * u, y: w.y + (d.y * along + n.y * across) * u })
    const palm = at(0.018, 0)
    // El pulgar mira hacia la cabeza cuando el brazo sube y hacia delante cuando baja.
    this.blob(this.front, [[palm, 0.042], [at(0.055, -0.025), 0.017], [at(0.062, 0), 0.018], [at(0.055, 0.025), 0.017], [at(0.02, -side * 0.042), 0.016]], glove)
    if (d.y < 0.1) { // levantada: se ven las almohadillas
      this.front.fillStyle(pad, 1).fillCircle(palm.x, palm.y, 0.019 * u)
      for (const x of [-0.024, 0, 0.024]) { const t = at(x ? 0.052 : 0.058, x); this.front.fillCircle(t.x, t.y, 0.0085 * u) }
    }
  }

  /** Pie: talón y deditos hacia fuera; en el aire, la punta cae. */
  private foot(ankle: V, side: number, air: number, shoe: number): void {
    const u = this.size
    const tilt = 0.5 * air
    const at = (x: number, y: number): V => ({ x: ankle.x + side * (x * Math.cos(tilt) - y * Math.sin(tilt)) * u, y: ankle.y + (x * Math.sin(tilt) + y * Math.cos(tilt)) * u })
    this.blob(this.back, [[at(-0.004, 0.012), 0.036], [at(0.022, 0.015), 0.034], [at(0.05, 0.006), 0.019], [at(0.056, 0.022), 0.019], [at(0.045, 0.033), 0.016]], shoe)
  }
}

/** Cose una prenda: su forma, rellena con el patrón y con contorno. */
function sew(g: CanvasRenderingContext2D, w: number, h: number, b: Brush, style: Style): void {
  g.clearRect(0, 0, w, h)
  g.save()
  const line = b === 'head' || b === 'hip' ? 6 : 5
  const shape = new Path2D()
  if (b === 'head') { // gorro de fiesta, un poco ladeado
    shape.moveTo(w * 0.17, h * 0.86)
    shape.quadraticCurveTo(w * 0.34, h * 0.42, w * 0.56, h * 0.16)
    shape.quadraticCurveTo(w * 0.72, h * 0.46, w * 0.83, h * 0.86)
    shape.quadraticCurveTo(w * 0.5, h * 1.04, w * 0.17, h * 0.86)
  } else if (b === 'hip') { // falda con vuelo
    shape.moveTo(w * 0.24, h * 0.08)
    shape.quadraticCurveTo(w * 0.5, h * 0.2, w * 0.76, h * 0.08)
    shape.lineTo(w * 0.96, h * 0.72)
    for (let i = 0; i < 4; i++) shape.quadraticCurveTo(w * (0.96 - 0.115 - i * 0.23), h * 1.12, w * (0.96 - (i + 1) * 0.23), h * 0.76)
    shape.closePath()
  } else shape.arc(w / 2, h / 2, w / 2 - line, 0, 7)
  g.save()
  g.clip(shape)
  paintPattern(g, Math.max(w, h), style, b === 'head' ? 40 : b === 'hip' ? 38 : 27)
  g.restore()
  g.strokeStyle = '#2b1030'
  g.lineWidth = line
  g.lineJoin = 'round'
  g.stroke(shape)
  if (b === 'head') { // pompón
    g.beginPath()
    g.arc(w * 0.56, h * 0.14, h * 0.105, 0, 7)
    g.fillStyle = shade(style.color, 0.7)
    g.fill()
    g.stroke()
  }
  g.restore()
}
