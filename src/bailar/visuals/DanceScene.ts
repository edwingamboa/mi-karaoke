import Phaser from 'phaser'
import type { FrameHint, Movement } from '../body/types'
import headUrl from './art/head.svg'
import happyUrl from './art/head-happy.svg'
import starUrl from './art/star.svg'
import tailUrl from './art/tail.svg'
import torsoUrl from './art/torso.svg'
import { PandaRig } from './rig'
import type { RigPose } from './pose'

const HOT = 0x00f0ff
const ACC = 0xff2bd6
const SUN = 0xffe14d
const BARS = 10
const LANTERNS = 10

/** Tarjeta que enseña el reto (o cómo volver) con un panda pequeño. */
interface Card { box: Phaser.GameObjects.Container; frame: Phaser.GameObjects.Graphics; rig: PandaRig; dots: Phaser.GameObjects.Graphics; arrow: Phaser.GameObjects.Graphics }

export class DanceScene extends Phaser.Scene {
  hero!: PandaRig
  private bg!: Phaser.GameObjects.Graphics
  private floor!: Phaser.GameObjects.Graphics
  private meter!: Phaser.GameObjects.Graphics
  private bar!: Phaser.GameObjects.Graphics
  private card!: Card
  private starIcon!: Phaser.GameObjects.Image
  private starText!: Phaser.GameObjects.Text
  private lanterns!: Phaser.GameObjects.Graphics
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter
  private sparkIn = 0
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter
  private energy = 0
  private shown = 0
  private stars = 0
  private time01 = 0
  private count = 0
  private goal = 0
  private hint: FrameHint | null = null
  private challenge: Movement | 'rest' | null = null
  private party = false
  /** Fiesta final: todo brilla más, siempre despacio. */
  private finale = false
  private clock = 0
  private partyBurst = 0

  constructor() { super('dance') }

  preload(): void {
    this.load.svg('head', headUrl)
    this.load.svg('headHappy', happyUrl)
    this.load.svg('torso', torsoUrl)
    this.load.svg('tail', tailUrl)
    this.load.svg('star', starUrl)
  }

  create(): void {
    this.bg = this.add.graphics()
    this.floor = this.add.graphics()
    this.meter = this.add.graphics()
    this.bar = this.add.graphics()
    this.lanterns = this.add.graphics()
    this.hero = new PandaRig(this, 400)

    const chip = this.make.graphics({}, false)
    chip.fillStyle(0xffffff).fillRoundedRect(0, 0, 18, 12, 4).generateTexture('chip', 18, 12)
    chip.clear().fillStyle(0xffffff).fillCircle(8, 8, 8).generateTexture('spark', 16, 16)
    chip.destroy()
    this.sparks = this.add.particles(0, 0, 'spark', {
      emitting: false, lifespan: 650, speed: { min: 20, max: 130 }, scale: { start: 1, end: 0 }, gravityY: 160,
      tint: [HOT, ACC, SUN], blendMode: 'ADD', maxAliveParticles: 90,
    })
    this.confetti = this.add.particles(0, 0, 'chip', {
      emitting: false, lifespan: 2200, speed: { min: 200, max: 620 }, angle: { min: 215, max: 325 }, gravityY: 620,
      rotate: { start: 0, end: 540 }, scale: { start: 1.1, end: 0.5 }, alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
      tint: [HOT, ACC, SUN, 0xffffff], maxAliveParticles: 120,
    })

    this.starIcon = this.add.image(0, 0, 'star')
    this.starText = this.add.text(0, 0, '0', { fontFamily: 'Rubik Variable, sans-serif', fontStyle: '800', fontSize: '60px', color: '#ffe14d' }).setOrigin(1, 0.5)

    const frame = this.add.graphics()
    const dots = this.add.graphics()
    const arrow = this.add.graphics()
    const rig = new PandaRig(this, 100)
    this.card = { frame, dots, arrow, rig, box: this.add.container(0, 0, [frame, rig, dots, arrow]).setVisible(false) }

    this.layout()
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this))
  }

  /* ---------- lo que pasa en el juego ---------- */

  reset(): void {
    this.stars = this.time01 = this.energy = this.shown = 0
    this.party = this.finale = false
    this.challenge = this.hint = null
    this.starText.setText('0')
    this.hero.play('idle').happy = false
    this.showCard()
    this.setHud(true)
  }

  setEnergy(v: number): void { this.energy = v }
  setTime(v: number): void { this.time01 = v }

  /** Postura en vivo, o null para que el panda se mueva solo. */
  setPose(p: RigPose | null): void { if (this.party) return; if (p) this.hero.target = p; else this.hero.play('idle') }

  setChallenge(c: Movement | 'rest' | null, goal = 0): void {
    this.challenge = c
    this.goal = goal
    this.count = 0
    this.showCard()
  }

  setProgress(count: number): void {
    this.count = count
    this.drawDots()
    this.tweens.add({ targets: this.card.dots, scale: { from: 1.18, to: 1 }, duration: 260, ease: 'Back.easeOut' })
    this.confetti.explode(8, this.hero.x, this.hero.y - this.hero.size * 0.9)
  }

  /** Cada movimiento tiene su efecto, también fuera de los retos. */
  react(m: Movement): void {
    if (this.party) return
    const { x, y, size } = this.hero
    if (m === 'armsUp') {
      for (const hand of this.hero.hands) this.sparks.explode(16, x + hand.x, y + hand.y)
      return
    }
    // Saltar y agacharse mandan ondas por la pista.
    const color = m === 'jump' ? SUN : HOT
    for (let i = 0; i < (m === 'jump' ? 3 : 2); i++) {
      const ring = this.add.ellipse(x, y, size * 0.5, size * 0.09).setStrokeStyle(size * 0.014, color, 0.9)
      this.children.moveBelow(ring, this.hero)
      this.tweens.add({ targets: ring, scale: 3.4, alpha: 0, delay: i * 170, duration: 800, ease: 'Quad.easeOut', onComplete: () => ring.destroy() })
    }
    if (m === 'jump') this.confetti.explode(10, x, y)
  }

  setHint(h: FrameHint | null): void { this.hint = h; this.showCard() }

  celebrate(): void { this.confetti.explode(45, this.hero.x, this.hero.y - this.hero.size * 0.5) }

  addStar(total: number, gained: number): void {
    const base = this.starIcon.displayWidth
    for (let i = 0; i < gained; i++) {
      const s = this.add.image(this.hero.x, this.hero.y - this.hero.size * 0.8, 'star').setDisplaySize(base * 1.5, base * 1.5)
      this.tweens.add({
        targets: s, x: this.starIcon.x, y: this.starIcon.y, displayWidth: base, displayHeight: base, angle: 360,
        delay: i * 160, duration: 750, ease: 'Cubic.easeInOut',
        onComplete: () => { s.destroy(); this.stars = Math.max(this.stars, total - gained + i + 1); this.starText.setText(String(this.stars)) },
      })
    }
  }

  setFinale(): void {
    this.setChallenge(null)
    this.finale = true
    this.partyBurst = 0
  }

  setParty(): void {
    this.finale = false
    this.party = true
    this.challenge = this.hint = null
    this.showCard()
    this.setHud(false)
    this.hero.play('party').happy = true
    this.partyBurst = 0
  }

  /* ---------- pintar ---------- */

  update(_t: number, dt: number): void {
    const ms = Math.min(dt, 100)
    this.clock += ms / 1000
    this.shown += (this.energy - this.shown) * (1 - Math.exp(-ms / 180))
    if (!this.party) this.hero.happy = this.shown > 35
    this.hero.step(ms)
    if (this.card.box.visible) { this.card.rig.step(ms); this.animateHint() }
    this.drawFloor()
    this.drawMeter()
    this.drawLanterns()
    // Bailando con ganas, las manos dejan chispas.
    if (!this.hint && this.shown > 40 && (this.sparkIn -= ms) <= 0) {
      this.sparkIn = 90
      for (const hand of this.hero.hands) this.sparks.emitParticleAt(this.hero.x + hand.x, this.hero.y + hand.y, 1)
    }
    if ((this.party || this.finale) && !this.hint && (this.partyBurst -= ms) <= 0) {
      this.partyBurst = this.finale ? 1000 : 1300
      this.confetti.explode(26, this.scale.width * Phaser.Math.FloatBetween(0.25, 0.75), this.scale.height * 0.6)
    }
  }

  private setHud(on: boolean): void { for (const o of [this.meter, this.bar, this.lanterns, this.starIcon, this.starText]) o.setVisible(on) }

  private layout(): void {
    const { width: w, height: h } = this.scale
    const ground = h * 0.9
    this.hero.size = Math.min(h * 0.74, w * 0.66)
    this.hero.setPosition(w * 0.6, ground)
    const s = Math.min(w, h) * 0.13
    this.starIcon.setPosition(w - s * 0.75, s * 0.85).setDisplaySize(s, s)
    this.starText.setPosition(w - s * 1.4, s * 0.88).setFontSize(s * 0.85)
    this.drawBackground(w, h, ground)
    this.showCard()
  }

  /** Bosque de bambú de neón: mismo negro, cian y rosa que el modo Cantar. */
  private drawBackground(w: number, h: number, ground: number): void {
    const g = this.bg.clear()
    g.fillStyle(0x05050a, 1).fillRect(0, 0, w, h)
    g.fillRadialGradient(w * 0.12, h * 0.05, 0, w * 0.6, [{ color: ACC, alpha: 0.24 }, { color: ACC, alpha: 0 }]).fillRect(0, 0, w, h)
    g.fillRadialGradient(w * 0.9, h * 0.75, 0, w * 0.55, [{ color: HOT, alpha: 0.2 }, { color: HOT, alpha: 0 }]).fillRect(0, 0, w, h)
    const canes = [0.03, 0.1, 0.19, 0.31, 0.8, 0.88, 0.97]
    canes.forEach((x, i) => {
      const color = i % 2 ? HOT : ACC
      const t = h * (0.012 + (i % 3) * 0.003)
      const seg = h * (0.15 + (i % 3) * 0.025)
      for (let y = ground, n = 0; y > -seg; y -= seg, n++) {
        g.lineStyle(t * 3, color, 0.05).strokeRoundedRect(x * w - t, y - seg + 4, t * 2, seg - 8, t * 0.7)
        g.lineStyle(Math.max(2, h * 0.003), color, 0.42).strokeRoundedRect(x * w - t, y - seg + 4, t * 2, seg - 8, t * 0.7)
        if ((n + i) % 3 === 1) {
          const d = i % 2 ? 1 : -1
          for (const a of [0.25, -0.35]) {
            const lx = x * w + d * h * 0.1 * Math.cos(a)
            const ly = y - seg - h * 0.1 * Math.sin(a)
            const mx = (x * w + lx) / 2
            const my = (y - seg + ly) / 2
            g.beginPath().moveTo(x * w, y - seg).lineTo(mx, my - h * 0.014).lineTo(lx, ly).lineTo(mx, my + h * 0.014).closePath().strokePath()
          }
        }
      }
    })
  }

  /** Pista de baile en perspectiva; brilla con la energía, despacio y sin destellos. */
  private drawFloor(): void {
    const { width: w, height: h } = this.scale
    const top = h * 0.8
    const g = this.floor.clear()
    const cols = 8
    const rows = 3
    const vx = w * 0.6
    const yAt = (r: number) => top + (h - top) * (r / rows) ** 1.5
    const xAt = (c: number, r: number) => vx + (c - cols / 2) * w * (0.15 + 0.09 * (r / rows) ** 1.5)
    g.fillStyle(0x05050a, 1).fillRect(0, top, w, h - top)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wave = 0.5 + 0.5 * Math.sin(this.clock * 1.4 + c * 0.9 + r * 1.7)
        const alpha = 0.08 + wave * (0.08 + (this.finale || this.party ? 0.42 : this.shown * 0.0032))
        const q = [{ x: xAt(c, r), y: yAt(r) }, { x: xAt(c + 1, r), y: yAt(r) }, { x: xAt(c + 1, r + 1), y: yAt(r + 1) }, { x: xAt(c, r + 1), y: yAt(r + 1) }] as Phaser.Math.Vector2[]
        g.fillStyle((r + c) % 2 ? HOT : ACC, alpha).fillPoints(q, true)
        g.lineStyle(2, (r + c) % 2 ? HOT : ACC, 0.3).strokePoints(q, true)
      }
    }
  }

  private drawMeter(): void {
    const { width: w, height: h } = this.scale
    const g = this.meter.clear()
    if (!g.visible) return
    const bw = Math.min(w, h) * 0.075
    const x = w - bw * 1.6
    const y0 = h * 0.74
    const step = (h * 0.5) / BARS
    for (let i = 0; i < BARS; i++) {
      const on = Phaser.Math.Clamp((this.shown / 100) * BARS - i + 0.15, 0, 1)
      const color = i < 5 ? HOT : i < 8 ? ACC : SUN
      g.fillStyle(color, 0.13 + 0.87 * on).fillRoundedRect(x, y0 - (i + 1) * step, bw, step * 0.72, step * 0.25)
    }
    const b = this.bar.clear()
    b.fillStyle(0xffffff, 0.12).fillRect(0, 0, w, h * 0.012)
    b.fillStyle(ACC, 1).fillRect(0, 0, w * this.time01, h * 0.012)
  }

  /** Farolillos: cada estrella enciende uno. Se ve el progreso sin saber contar. */
  private drawLanterns(): void {
    const { width: w, height: h } = this.scale
    const g = this.lanterns.clear()
    const x0 = w * 0.13
    const x1 = this.starIcon.x - this.starIcon.displayWidth * 2.4
    const top = h * 0.035
    const at = (k: number) => ({ x: x0 + (x1 - x0) * k, y: top + Math.sin(k * Math.PI) * h * 0.05 })
    g.lineStyle(Math.max(2, h * 0.004), 0x5a5a80, 1)
    for (let i = 0; i < 20; i++) { const a = at(i / 20); const b = at((i + 1) / 20); g.lineBetween(a.x, a.y, b.x, b.y) }
    const r = Math.min(h * 0.028, (x1 - x0) / LANTERNS / 2.6)
    // Al completar la fila se empieza otra encima, con otro color.
    const lap = Math.floor(this.stars / LANTERNS)
    const lit = this.stars % LANTERNS
    const colors = [0x232338, HOT, ACC, SUN]
    const color = (l: number) => (l === 0 ? colors[0] : colors[((l - 1) % 3) + 1])
    for (let i = 0; i < LANTERNS; i++) {
      const p = at((i + 0.5) / LANTERNS)
      const y = p.y + r * 1.7
      const l = lap + (i < lit ? 1 : 0)
      if (l) g.fillStyle(color(l), 0.16).fillCircle(p.x, y, r * (2 + 0.15 * Math.sin(this.clock * 2 + i)))
      g.lineStyle(Math.max(2, h * 0.003), 0x5a5a80, 1).lineBetween(p.x, p.y, p.x, y - r)
      g.fillStyle(color(l), 1).fillEllipse(p.x, y, r * 2, r * 2.3)
      if (l) g.fillStyle(0xffffff, 0.75).fillEllipse(p.x - r * 0.25, y - r * 0.2, r * 0.5, r * 0.9)
    }
  }

  private showCard(): void {
    const { box, frame, rig, dots, arrow } = this.card
    const what = this.hint ?? this.challenge
    this.hero.setAlpha(this.hint ? 0.25 : 1)
    if (!what) { box.setVisible(false); return }
    const { width: w, height: h } = this.scale
    const s = this.hint ? Math.min(h * 0.74, w * 0.6) : Math.min(h * 0.56, w * 0.32)
    const appear = !box.visible
    box.setVisible(true).setPosition(this.hint ? w * 0.5 : s * 0.5 + w * 0.025, h * 0.5)
    const color = this.hint ? SUN : what === 'rest' ? HOT : ACC
    frame.clear()
    frame.lineStyle(s * 0.07, color, 0.16).strokeRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    frame.fillStyle(0x0b0b16, 0.94).fillRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    frame.lineStyle(s * 0.018, color, 1).strokeRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    rig.size = s * (this.hint ? 0.66 : 0.84)
    rig.setPosition(0, s * 0.35).setScale(1)
    rig.happy = true
    rig.play(this.hint ? 'walk' : (what as Movement | 'rest'))
    arrow.clear()
    dots.setPosition(0, s * 0.43)
    this.drawDots()
    if (appear) this.tweens.add({ targets: box, scale: { from: 0.6, to: 1 }, duration: 320, ease: 'Back.easeOut' })
  }

  private drawDots(): void {
    const g = this.card.dots.clear()
    if (this.hint || !this.goal) return
    const r = this.card.rig.size * 0.045
    for (let i = 0; i < this.goal; i++) {
      const x = (i - (this.goal - 1) / 2) * r * 3.4
      if (i < this.count) g.fillStyle(SUN, 1).fillCircle(x, 0, r)
      else g.lineStyle(r * 0.35, 0xffffff, 0.75).strokeCircle(x, 0, r)
    }
  }

  /** Cómo volver: el panda pequeño camina en la dirección que toca, con una flecha grande. */
  private animateHint(): void {
    if (!this.hint) return
    const { rig, arrow, box } = this.card
    const s = rig.size / 0.66
    const k = Phaser.Math.Easing.Sine.InOut(Math.min(1, ((this.clock / 2.2) % 1) * 1.35))
    arrow.clear()
    if (this.hint === 'stepBack') { rig.setScale(1.25 - 0.6 * k).setPosition(0, s * (0.42 - 0.2 * k)); return }
    const dir = this.hint === 'moveLeft' ? -1 : 1
    rig.setScale(0.85).setPosition(dir * s * (-0.3 + 0.3 * k), s * 0.24)
    const y = s * 0.38
    const x = dir * s * 0.12
    arrow.lineStyle(s * 0.035, SUN, 1).lineBetween(-x * 1.4, y, x, y)
    arrow.fillStyle(SUN, 1).fillTriangle(x + dir * s * 0.1, y, x, y - s * 0.055, x, y + s * 0.055)
    box.setAlpha(1)
  }
}
