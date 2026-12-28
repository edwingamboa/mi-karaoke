import Phaser from 'phaser'
import type { Brush } from '../body/types'
import { CHARACTERS, type CharacterId } from './characters'
import { makeOutfit, shade, toNumber, type Outfit } from './outfit'
import { HEAD_BOX, sewBottom, sewCuff, sewHeadwear } from './wardrobe'
import { CLIPS, STAND, follow, type Clip, type RigPose } from './pose'

/* Proporciones de los personajes, en fracciones de su altura total. */
const LEG = 0.325
/** Altura de la cadera, de pie. */
export const HIP_UP = LEG
/** Altura de la coronilla, donde lleva la esponja. */
export const CROWN_UP = LEG + 0.175 + 0.025 + 0.02 + 0.255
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

const INK = 0x2b1030
/** Filo de neón, para que las patas oscuras se vean sobre el fondo negro. */
const GLOW = 0x0fa9b8
const STEPS = 18

/** Cabeza y lo que lleva puesto comparten medidas y giro: el cuello está en y = 170 del dibujo. */
const HEAD = { w: 0.48, h: (0.48 * HEAD_BOX.h) / HEAD_BOX.w, originY: (170 - HEAD_BOX.y) / HEAD_BOX.h }
const CUFF = 0.105
const HIPS = { w: 0.36, h: 0.17 }
const SIDES = { '-1': { hand: 'handL', foot: 'footL' }, 1: { hand: 'handR', foot: 'footR' } } as const
let rigs = 0

interface V { x: number; y: number }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const between = (a: V, b: V, k: number): V => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) })

/** Personaje articulado. El origen del contenedor es el suelo, entre los pies. */
export class DancerRig extends Phaser.GameObjects.Container {
  pose: RigPose = { ...STAND }
  /** Postura en vivo (la de la persona). Si es null se reproduce `clip`. */
  target: RigPose | null = null
  clip: Clip = 'idle'
  happy = false
  /** Dónde tiene que llevar cada esponja (coordenadas del contenedor) y si está apoyada. Brazos y piernas se estiran hasta ahí. */
  pins: Partial<Record<Brush, V & { down: boolean }>> = {}
  /** 0–1: lo apoyada que está cada mano, para que se vea cambiar. */
  private pressed = { handL: 0, handR: 0 }
  private character: CharacterId = 'panda'
  /** De dónde sale la luz de cada parte, en coordenadas del contenedor. */
  readonly spots: Record<Brush, V> = { handL: { x: 0, y: 0 }, handR: { x: 0, y: 0 }, footL: { x: 0, y: 0 }, footR: { x: 0, y: 0 }, head: { x: 0, y: 0 }, hip: { x: 0, y: 0 } }
  private outfit = makeOutfit('neon')
  private clothes: Record<Brush, Phaser.GameObjects.Image>
  private id = ++rigs
  private t = Math.random() * 3
  private tailAngle = 0
  private back: Phaser.GameObjects.Graphics
  private front: Phaser.GameObjects.Graphics
  /** Manos y esponjas: por delante de la cabeza, para no perderlas de vista al dibujar. */
  private hands: Phaser.GameObjects.Graphics
  private torso: Phaser.GameObjects.Image
  private headImg: Phaser.GameObjects.Image
  private tail: Phaser.GameObjects.Image
  private shadow: Phaser.GameObjects.Ellipse

  constructor(scene: Phaser.Scene, public size: number) {
    super(scene)
    this.shadow = scene.add.ellipse(0, 0, 10, 10, 0x000000, 0.45)
    this.tail = scene.add.image(0, 0, 'panda-tail').setOrigin(0.42, 0.96)
    this.back = scene.add.graphics()
    this.torso = scene.add.image(0, 0, 'panda-torso').setOrigin(0.5, 0.86)
    this.headImg = scene.add.image(0, 0, 'panda-head').setOrigin(0.5, HEAD.originY)
    this.front = scene.add.graphics()
    this.hands = scene.add.graphics()
    const cloth = (b: Brush) => scene.add.image(0, 0, this.cloth(b))
    this.wear(this.outfit)
    this.clothes = { handL: cloth('handL'), handR: cloth('handR'), footL: cloth('footL'), footR: cloth('footR'), head: cloth('head').setOrigin(0.5, HEAD.originY), hip: cloth('hip').setOrigin(0.5, 0.3) }
    const c = this.clothes
    this.add([this.shadow, this.tail, this.back, c.footL, c.footR, this.torso, c.hip, this.front, this.headImg, c.head, c.handL, c.handR, this.hands])
    scene.add.existing(this)
  }

  private cloth(b: Brush): string { return `cloth-${this.id}-${b}` }

  setCharacter(id: CharacterId): void { this.character = id; this.wear(this.outfit) }

  /** Se pone la ropa: cada prenda lleva el color y el patrón de la luz que lanza esa parte. */
  wear(outfit: Outfit): void {
    this.outfit = outfit
    const { headwear, bottom } = CHARACTERS[this.character]
    for (const b of Object.keys(outfit) as Brush[]) {
      const [w, h] = b === 'head' ? [360, 405] : b === 'hip' ? [216, 102] : [72, 72]
      const key = this.cloth(b)
      const tex = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.CanvasTexture) : this.scene.textures.createCanvas(key, w, h)!
      const g = tex.getContext()
      if (b === 'head') sewHeadwear(g, headwear, outfit[b])
      else if (b === 'hip') sewBottom(g, bottom, outfit[b])
      else sewCuff(g, outfit[b])
      tex.refresh()
    }
  }

  play(clip: Clip): this { this.pins = {}; if (this.clip !== clip) { this.clip = clip; this.t = 0 } this.target = null; return this }

  step(dtMs: number): void {
    this.t += dtMs / 1000
    follow(this.pose, this.target ?? CLIPS[this.clip](this.t), dtMs, this.target ? 45 : 70)
    this.draw(dtMs)
  }

  /** La esponja va hacia su sitio sin saltos; sin sitio propio, donde la lleve la postura. */
  private toward(b: Brush, natural: V, dtMs: number): V {
    const goal = this.pins[b] ?? natural
    const k = 1 - Math.exp(-dtMs / (this.pins[b] ? 30 : 60))
    const s = this.spots[b]
    if (this.target) this.spots[b] = { x: lerp(s.x, goal.x, k), y: lerp(s.y, goal.y, k) }
    else this.spots[b] = { x: goal.x, y: goal.y }
    return this.spots[b]
  }

  private draw(dtMs: number): void {
    const u = this.size
    const p = this.pose
    const cx = p.x * u * 0.9
    // Al saltar sube todo; al agacharse solo baja la cadera, los pies se quedan.
    const hipH = p.rise >= 0 ? LEG + p.rise * 1.1 : Math.max(0.13, LEG + p.rise * 0.75)
    const hip = this.toward('hip', { x: cx, y: -hipH * u }, dtMs)
    const lean = Phaser.Math.Clamp(p.lean * (this.pins.hip ? 1.8 : 1), -0.6, 0.6)
    const cos = Math.cos(lean)
    const sin = Math.sin(lean)
    /** Punto relativo a la cadera, girado con el tronco: hombros y caderas van pegados a él. */
    const body = (x: number, up: number): V => ({ x: hip.x + (x * cos + up * sin) * u, y: hip.y + (x * sin - up * cos) * u })
    // El tronco se encoge un poco al agacharse y se estira al saltar.
    const stretch = Phaser.Math.Clamp(1 + p.rise * 0.45, 0.9, 1.07)

    const look = CHARACTERS[this.character]
    this.back.clear()
    this.front.clear()
    this.hands.clear()
    const air = Math.min(p.lup, p.rup)
    this.shadow.setPosition(hip.x, 0).setSize(0.42 * u * (1 - air), 0.07 * u * (1 - air))

    for (const [side, fx, up] of [[-1, p.lx, p.lup], [1, p.rx, p.rup]] as const) {
      const a = body(side * HIP.half, HIP.up)
      const b = SIDES[side].foot
      const ankle = this.toward(b, { x: hip.x + fx * u * 0.95, y: -(0.045 + up * 1.1) * u }, dtMs)
      const knee = this.bend(a, ankle, BONE * u, side)
      const color = toNumber(this.outfit[b].color)
      this.limb(this.back, a, knee, ankle, LEG_R, 0.42, look.leg, color)
      this.foot(ankle, side, Math.min(1, up * 5), color)
      this.clothes[b].setPosition(ankle.x, ankle.y - 0.028 * u).setDisplaySize(CUFF * u, CUFF * u)
    }

    this.torso.setTexture(`${this.character}-torso`).setPosition(hip.x, hip.y + 0.03 * u).setRotation(lean).setDisplaySize((0.285 * u) / Math.sqrt(stretch), 0.33 * u * stretch)

    this.clothes.hip.setPosition(hip.x, hip.y - 0.035 * u).setRotation(lean).setDisplaySize(HIPS.w * u, HIPS.h * u)

    // La cola se mece con retraso: da vida sin animarla a mano.
    this.tailAngle += (1.15 - p.lean * 1.5 + 0.18 * Math.sin(this.t * 2.2) - this.tailAngle) * (1 - Math.exp(-dtMs / 160))
    this.tail.setTexture(`${this.character}-tail`).setPosition(hip.x + 0.05 * u, hip.y + 0.01 * u).setRotation(this.tailAngle).setDisplaySize(0.17 * u, 0.38 * u)

    const neck = body(0, (SHOULDER.up + 0.025) * stretch)
    // La coronilla lleva la esponja: con sitio propio, la cabeza se ladea y va hacia él.
    const pin = this.pins.head
    const crown = 0.255 * u
    const still = lean * 0.6 + p.head
    const top = this.toward('head', { x: neck.x + Math.sin(still) * crown, y: neck.y - 0.02 * u - Math.cos(still) * crown }, dtMs)
    const turn = pin ? Phaser.Math.Clamp((top.x - neck.x) / (0.42 * u), -0.55, 0.55) : still
    this.headImg.setTexture(`${this.character}-${this.happy ? 'head-happy' : 'head'}`)
      .setPosition(top.x - Math.sin(turn) * crown, top.y + Math.cos(turn) * crown).setRotation(turn)
      .setDisplaySize(HEAD.w * u, HEAD.h * u)
    // El cuello se estira con la cabeza, como los brazos.
    const chin = { x: top.x - Math.sin(turn) * 0.24 * u, y: top.y + Math.cos(turn) * 0.24 * u }
    this.limb(this.front, between(neck, hip, 0.12), between(neck, chin, 0.4), chin, [0.045, 0.042, 0.045], 0, look.leg, look.leg)
    this.clothes.head.setPosition(this.headImg.x, this.headImg.y).setRotation(turn).setDisplaySize(HEAD.w * u, HEAD.h * u)

    for (const [side, ux, uy, fx, fy] of [[-1, p.lux, p.luy, p.lfx, p.lfy], [1, p.rux, p.ruy, p.rfx, p.rfy]] as const) {
      const s = body(side * SHOULDER.half, SHOULDER.up * stretch)
      const [upper, fore] = this.armAngles(side, ux, uy, fx, fy)
      const b = SIDES[side].hand
      const bent = { x: s.x + upper.x * UPPER * u, y: s.y + upper.y * UPPER * u }
      const wrist = this.toward(b, { x: bent.x + fore.x * FORE * u, y: bent.y + fore.y * FORE * u }, dtMs)
      const held = this.pins[b]
      const e = held ? this.elbow(s, wrist, side) : bent
      if (held) { const d = Math.hypot(wrist.x - e.x, wrist.y - e.y) || 1; fore.x = (wrist.x - e.x) / d; fore.y = (wrist.y - e.y) / d }
      const color = toNumber(this.outfit[b].color)
      this.limb(this.front, s, e, wrist, ARM_R, 0.5, look.sleeve, color)
      this.pressed[b] += ((held?.down ? 1 : 0) - this.pressed[b]) * (1 - Math.exp(-dtMs / 60))
      if (this.target) this.sponge(wrist, this.pressed[b], color, toNumber(shade(this.outfit[b].color, -0.35)))
      this.hand(wrist, fore, side, color, toNumber(shade(this.outfit[b].color, 0.6)))
      this.clothes[b].setPosition(wrist.x - fore.x * 0.03 * u, wrist.y - fore.y * 0.03 * u).setDisplaySize(CUFF * u, CUFF * u)
    }
  }

  /** Codo de un brazo que se estira lo que haga falta: doblado cerca del cuerpo, casi recto lejos. */
  private elbow(a: V, b: V, side: number): V {
    const len = (UPPER + FORE) * this.size
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const slack = d < len ? Math.sqrt(len * len - d * d) / 2 : 0.05 * this.size
    // Dobla hacia abajo y hacia fuera.
    const n = { x: -(b.y - a.y) / d, y: (b.x - a.x) / d }
    const way = n.y + n.x * side * 0.5 >= 0 ? 1 : -1
    return { x: (a.x + b.x) / 2 + n.x * way * slack, y: (a.y + b.y) / 2 + n.y * way * slack }
  }

  /** Esponja que lleva en la mano. Apoyada se ve grande y con un aro claro; levantada, pequeña y apagada. */
  private sponge(w: V, down: number, color: number, pore: number): void {
    const g = this.hands
    const u = this.size
    const r = u * lerp(0.055, 0.082, down)
    if (down > 0.05) g.lineStyle(u * 0.014, 0xffffff, 0.9 * down).strokeCircle(w.x, w.y, r * 1.5)
    g.fillStyle(INK, 0.95).fillRoundedRect(w.x - r * 1.12, w.y - r * 1.12, r * 2.24, r * 2.24, r * 0.55)
    g.fillStyle(color, lerp(0.55, 1, down)).fillRoundedRect(w.x - r, w.y - r, r * 2, r * 2, r * 0.45)
    g.fillStyle(pore, 0.8)
    for (const [x, y, q] of [[-0.68, -0.62, 0.13], [0.62, -0.7, 0.1], [0.74, 0.3, 0.12], [-0.74, 0.42, 0.1], [0.1, 0.78, 0.13], [-0.1, -0.8, 0.09]]) g.fillCircle(w.x + x * r, w.y + y * r, q * r)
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
   * Empieza del color de la ropa y sin contorno, para que nazca del tronco, y acaba en manga o media.
   */
  private limb(g: Phaser.GameObjects.Graphics, a: V, joint: V, b: V, r: readonly [number, number, number], sock: number, coat: number, sleeve: number): void {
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
    // Estirada hacen falta más puntos para que no se vea a trozos.
    const long = Math.hypot(joint.x - a.x, joint.y - a.y) + Math.hypot(b.x - joint.x, b.y - joint.y)
    const steps = Math.max(STEPS, Math.ceil(long / (r[2] * u * 0.45)))
    for (const [extra, color] of [[0.0165, GLOW], [0.0105, INK], [0, coat]] as const) {
      for (let i = 0; i <= steps; i++) {
        const k = i / steps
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
    this.blob(this.hands, [[palm, 0.042], [at(0.055, -0.025), 0.017], [at(0.062, 0), 0.018], [at(0.055, 0.025), 0.017], [at(0.02, -side * 0.042), 0.016]], glove)
    if (d.y < 0.1) { // levantada: se ven las almohadillas
      this.hands.fillStyle(pad, 1).fillCircle(palm.x, palm.y, 0.019 * u)
      for (const x of [-0.024, 0, 0.024]) { const t = at(x ? 0.052 : 0.058, x); this.hands.fillCircle(t.x, t.y, 0.0085 * u) }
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
