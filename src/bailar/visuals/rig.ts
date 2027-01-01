import Phaser from 'phaser'
import type { Brush } from '../body/types'
import { CHARACTERS, type CharacterId } from './characters'
import { makeOutfit, shade, toNumber, type Outfit } from './outfit'
import { HEAD_BOX, sewBottom, sewCuff, sewHeadwear } from './wardrobe'
import { joints, STAND, type RigPose, type V } from '../figure'
import { CLIPS, follow, type Clip } from './pose'

/** Grosor (radio) al principio, en la articulación y al final. */
const ARM_R = [0.05, 0.041, 0.034] as const
const LEG_R = [0.066, 0.052, 0.04] as const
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

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const between = (a: V, b: V, k: number): V => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) })

/** Personaje articulado. El origen del contenedor es el suelo, entre los pies. */
export class DancerRig extends Phaser.GameObjects.Container {
  pose: RigPose = { ...STAND }
  /** Postura en vivo (la de la persona). Si es null se reproduce `clip`. */
  target: RigPose | null = null
  clip: Clip = 'idle'
  happy = false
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
  /** Por delante de la cara: así no se pierde de vista lo que dibujan. */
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
    this.add([this.shadow, this.tail, this.back, c.footL, c.footR, this.torso, c.hip, this.front, this.headImg, c.head, this.hands, c.handL, c.handR])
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

  play(clip: Clip): this { if (this.clip !== clip) { this.clip = clip; this.t = 0 } this.target = null; return this }

  /** Quieto en una postura, para la foto. */
  hold(pose: RigPose): void {
    Object.assign(this.pose, pose)
    this.happy = true
    this.t = 0
    this.draw(1e5) // la cola, ya en su sitio
  }

  step(dtMs: number): void {
    this.t += dtMs / 1000
    follow(this.pose, this.target ?? CLIPS[this.clip](this.t), dtMs, this.target ? 45 : 70)
    this.draw(dtMs)
  }

  private draw(dtMs: number): void {
    const u = this.size
    const p = this.pose
    const j = joints(p)
    const px = (v: V): V => ({ x: v.x * u, y: v.y * u })
    const hip = px(j.hip)
    const { stretch } = j

    const look = CHARACTERS[this.character]
    this.back.clear()
    this.front.clear()
    this.hands.clear()
    const air = Math.min(0.6, Math.min(p.lup, p.rup))
    this.shadow.setPosition(hip.x, 0).setSize(0.42 * u * (1 - air), 0.07 * u * (1 - air))

    for (const [side, leg, up] of [[-1, j.legs.l, p.lup], [1, j.legs.r, p.rup]] as const) {
      const [a, knee, ankle] = [px(leg.from), px(leg.joint), px(leg.end)]
      const b = SIDES[side].foot
      const color = toNumber(this.outfit[b].color)
      this.limb(this.back, a, knee, ankle, LEG_R, 0.42, look.leg, color)
      this.foot(ankle, side, Math.min(1, up * 5), color)
      this.clothes[b].setPosition(ankle.x, ankle.y - 0.028 * u).setDisplaySize(CUFF * u, CUFF * u)
      this.spots[b] = ankle
    }

    this.torso.setTexture(`${this.character}-torso`).setPosition(hip.x, hip.y + 0.03 * u).setRotation(p.lean).setDisplaySize((0.285 * u) / Math.sqrt(stretch), 0.33 * u * stretch)

    this.clothes.hip.setPosition(hip.x, hip.y - 0.035 * u).setRotation(p.lean).setDisplaySize(HIPS.w * u, HIPS.h * u)
    this.spots.hip = hip

    // La cola se mece con retraso: da vida sin animarla a mano.
    this.tailAngle += (1.15 - p.lean * 1.5 + 0.18 * Math.sin(this.t * 2.2) - this.tailAngle) * (1 - Math.exp(-dtMs / 160))
    this.tail.setTexture(`${this.character}-tail`).setPosition(hip.x + 0.05 * u, hip.y + 0.01 * u).setRotation(this.tailAngle).setDisplaySize(0.17 * u, 0.38 * u)

    const neck = px(j.neck)
    this.headImg.setTexture(`${this.character}-${this.happy ? 'head-happy' : 'head'}`).setPosition(neck.x, neck.y).setRotation(j.turn).setDisplaySize(HEAD.w * u, HEAD.h * u)
    this.clothes.head.setPosition(this.headImg.x, this.headImg.y).setRotation(j.turn).setDisplaySize(HEAD.w * u, HEAD.h * u)
    this.spots.head = px(j.crown)

    for (const [side, arm] of [[-1, j.arms.l], [1, j.arms.r]] as const) {
      const [s, e, wrist] = [px(arm.from), px(arm.joint), px(arm.end)]
      const fore = { x: wrist.x - e.x, y: wrist.y - e.y }
      const b = SIDES[side].hand
      const color = toNumber(this.outfit[b].color)
      this.limb(this.front, s, e, wrist, ARM_R, 0.5, look.sleeve, color)
      this.hand(wrist, fore, side, color, toNumber(shade(this.outfit[b].color, 0.6)))
      this.clothes[b].setPosition(lerp(e.x, wrist.x, 0.8), lerp(e.y, wrist.y, 0.8)).setDisplaySize(CUFF * u, CUFF * u)
      this.spots[b] = wrist
    }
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
    for (const [extra, color] of [[0.0165, GLOW], [0.0105, INK], [0, coat]] as const) {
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
