import Phaser from 'phaser'
import type { Brush, FrameHint } from '../body/types'
import type { Dab } from '../rules/painting'
import { artUrl, CHARACTER_IDS, PARTS, type CharacterId } from './characters'
import { makeOutfit, shade, toNumber, type Outfit } from './outfit'
import { DancerRig } from './rig'
import { HERO, tall, type RigPose } from '../figure'

const ACC = 0xff2bd6
const SUN = 0xffe14d
const DARK = 0x05050a
/** Lo que tarda la esponja en llegar a su sitio: la pintura sale a la vez, no antes. */
const SPONGE_MS = 45
const SPIN_MS = 800
interface Spot { x: number; y: number; down: boolean }
/** Una esponja sobre el vidrio. press = 0–1, lo apoyada que se ve. */
interface Shown { x: number; y: number; press: number; seen: number }

/** Tarjeta que enseña cómo volver al encuadre con un personaje pequeño. */
interface Card { box: Phaser.GameObjects.Container; frame: Phaser.GameObjects.Graphics; rig: DancerRig; arrow: Phaser.GameObjects.Graphics }

/** Lo que se mueve delante del cuadro: el personaje, la invitación a girar y el medidor. */
export class DanceScene extends Phaser.Scene {
  hero!: DancerRig
  /** Pinta ese tramo dentro de `waitMs`. */
  onLand: (dab: Dab, waitMs?: number) => void = () => {}
  onStep: (ms: number) => void = () => {}
  /** 0–1, suave: máximo en cada golpe de la música. 0 si no se conoce. */
  pulse = 0
  private outfit: Outfit = makeOutfit('neon')
  private halo!: Phaser.GameObjects.Graphics
  private ring!: Phaser.GameObjects.Graphics
  private meter!: Phaser.GameObjects.Graphics
  private bar!: Phaser.GameObjects.Graphics
  private card!: Card
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter
  private energy = 0
  private shown = 0
  private fill = 0
  private fillShown = 0
  private time01 = 0
  private hint: FrameHint | null = null
  /** Invitación a dar la vuelta: 0 = no se ve. */
  private invite = 0
  private inviting = false
  /** Lo cargado que está un truco, 0–1; charge se le acerca poco a poco. */
  private charging = 0
  private charge = 0
  /** El personaje festeja: solo al final. */
  private party = false
  /** La pose final: ya no se pinta; el aro de los pies cuenta lo que falta. */
  private posing = false
  /** Aparte, fuera de la vista: hace las fotos. */
  private photo!: DancerRig
  private clock = 0
  private sponges: Partial<Record<Brush, Spot>> = {}
  private glass!: Phaser.GameObjects.Graphics
  private held: Partial<Record<Brush, Shown>> = {}
  private partyBurst = 0
  /** Vuelta del personaje, de 0 a 1; 1 = no está girando. */
  private spinning = 1

  constructor() { super('dance') }

  preload(): void {
    for (const id of CHARACTER_IDS) for (const part of PARTS) this.load.svg(`${id}-${part}`, artUrl(id, part))
  }

  create(): void {
    const chip = this.make.graphics({}, false)
    chip.fillStyle(0xffffff).fillRoundedRect(0, 0, 18, 12, 4).generateTexture('chip', 18, 12)
    chip.destroy()

    this.halo = this.add.graphics()
    this.ring = this.add.graphics()
    this.glass = this.add.graphics()
    this.hero = new DancerRig(this, 400)
    this.meter = this.add.graphics()
    this.bar = this.add.graphics()
    this.confetti = this.add.particles(0, 0, 'chip', {
      emitting: false, lifespan: 2200, speed: { min: 200, max: 620 }, angle: { min: 215, max: 325 }, gravityY: 620,
      rotate: { start: 0, end: 540 }, scale: { start: 1.1, end: 0.5 }, alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
      tint: [0x00f0ff, ACC, SUN, 0xffffff], maxAliveParticles: 120,
    })
    const frame = this.add.graphics()
    const arrow = this.add.graphics()
    const rig = new DancerRig(this, 100)
    this.card = { frame, arrow, rig, box: this.add.container(0, 0, [frame, rig, arrow]).setVisible(false) }

    this.photo = new DancerRig(this, 100).removeFromDisplayList()

    this.layout()
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this))
  }

  /* ---------- lo que pasa en el juego ---------- */

  reset(): void {
    this.pulse = this.time01 = this.energy = this.shown = this.fill = this.fillShown = this.invite = this.charging = this.charge = 0
    this.spinning = 1
    this.party = this.posing = false
    this.hint = null
    this.inviting = false
    this.sponges = {}
    this.held = {}
    this.hero.play('idle')
    this.layout()
  }

  /** Ropa y colores nuevos. worn = lo que se le ve puesto: las partes apagadas, en gris. */
  wear(outfit: Outfit, worn = outfit): void {
    this.outfit = outfit
    this.hero.wear(worn)
    this.card.rig.wear(worn)
  }

  setCharacter(id: CharacterId): void { this.hero.setCharacter(id); this.card.rig.setCharacter(id); this.photo.setCharacter(id) }
  setEnergy(v: number): void { this.energy = v }
  setTime(v: number): void { this.time01 = v }
  setFill(v: number): void { this.fill = v; if (v < 1) this.inviting = false }
  /** El cuadro está lleno: una flecha da vueltas a sus pies hasta que gire. */
  inviteTurn(): void { this.inviting = true }
  /** Agachada o quieta como estatua: un aro a sus pies se va cerrando hasta que sale el truco. */
  setCharge(v: number): void { if (!this.posing) this.charging = v }
  setHint(h: FrameHint | null): void { if (this.party) return; this.hint = h; this.showCard() }

  /** Postura en vivo, o null para que el personaje se mueva solo. */
  setPose(p: RigPose | null): void { if (this.party) return; if (p) this.hero.target = p; else this.hero.play('idle') }

  /** Da una vuelta entera, como la persona. */
  spin(): void { this.spinning = 0 }

  /** Dónde va cada esponja, en fracciones del cuadro. Se ven sobre el vidrio, detrás del personaje. */
  setSponges(at: Partial<Record<Brush, Spot>>): void { this.sponges = at }

  /** La pintura aparece cuando la esponja llega. */
  paint(dab: Dab): void { this.onLand(dab, SPONGE_MS) }

  /** La pose final. left = lo que falta, de 1 a 0: el aro de sus pies se va cerrando. */
  setPosing(left: number): void {
    this.posing = true
    this.inviting = false
    this.charging = 1 - left
  }

  /** La postura de ahora, centrada, con la ropa de cada cuadro: una foto sin fondo, del tamaño del cuadro. */
  async takePhotos(outfits: readonly Outfit[], w: number, h: number): Promise<HTMLCanvasElement[]> {
    const pose = { ...this.hero.pose, x: 0 }
    const u = h * tall(w / h)
    const [x, y] = [w / 2, h * HERO.floor]
    const film = this.textures.addDynamicTexture(`photo-${++this.photos}`, w, h)!
    const shots: HTMLCanvasElement[] = []
    try {
      for (const outfit of outfits) {
        this.photo.wear(outfit)
        this.photo.size = u
        this.photo.hold(pose)
        film.clear().draw(this.photo, x, y).render()
        const image = await new Promise<HTMLImageElement>((ok) => film.snapshot((i) => ok(i as HTMLImageElement)))
        await image.decode()
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const g = c.getContext('2d')!
        // Sombra suave detrás, como jugando: se distingue aunque el cuadro esté lleno de color.
        g.save()
        g.translate(x + this.photo.spots.hip.x, y - u * 0.46)
        g.scale(1, 1.25)
        const soft = g.createRadialGradient(0, 0, 0, 0, 0, u * 0.5)
        soft.addColorStop(0, '#05050a99')
        soft.addColorStop(0.55, '#05050a66')
        soft.addColorStop(1, '#05050a00')
        g.fillStyle = soft
        g.fillRect(-u, -u, u * 2, u * 2)
        g.restore()
        g.drawImage(image, 0, 0)
        shots.push(c)
      }
    } finally { film.destroy() }
    return shots
  }

  private photos = 0

  /** Final: el personaje, pequeño, baila debajo de los collages. */
  setParty(): void {
    this.party = true
    this.posing = false
    this.charging = 0
    this.hint = null
    this.inviting = false
    this.hero.play('party')
    this.partyBurst = 0
    this.layout()
  }

  /* ---------- pintar ---------- */

  update(_t: number, dt: number): void {
    const ms = Math.min(dt, 100)
    this.clock += ms / 1000
    this.shown += (this.energy - this.shown) * (1 - Math.exp(-ms / 180))
    this.fillShown += (this.fill - this.fillShown) * (1 - Math.exp(-ms / 250))
    this.hero.happy = this.party || this.posing || this.shown > 30
    this.hero.step(ms)
    this.spinning = Math.min(1, this.spinning + ms / SPIN_MS)
    const turn = Math.cos(Phaser.Math.Easing.Sine.InOut(this.spinning) * Math.PI * 2)
    const sx = (1 - 0.035 * this.pulse) * (Math.abs(turn) < 0.12 ? 0.12 * (turn < 0 ? -1 : 1) : turn)
    this.hero.setScale(sx, 1 + 0.06 * this.pulse) // rebota con los pies en el suelo
    this.hero.x = this.scale.width * 0.5 + this.hero.spots.hip.x * (1 - turn) // gira sobre sí, no sobre el centro
    if (this.card.box.visible) { this.card.rig.step(ms); this.animateHint() }
    this.drawSponges(ms)
    this.onStep(ms)
    this.drawHalo()
    this.drawInvite(ms)
    this.drawCharge(ms)
    this.drawMeter()
    if (this.party && (this.partyBurst -= ms) <= 0) {
      this.partyBurst = 1300
      this.confetti.explode(24, this.scale.width * Phaser.Math.FloatBetween(0.2, 0.8), this.scale.height * 0.7)
    }
  }

  /** Apoyada se ve grande y con un aro claro; levantada, pequeña y apagada. Las de pies y cabeza solo se ven al pintar. */
  private drawSponges(ms: number): void {
    const g = this.glass.clear()
    const live = this.hero.target !== null && !this.party && !this.posing && this.spinning >= 1
    const ease = (tau: number) => 1 - Math.exp(-ms / tau)
    const u = this.hero.size
    for (const b of Object.keys(this.outfit) as Brush[]) {
      const at = live ? this.sponges[b] : undefined
      const hand = b === 'handL' || b === 'handR' || b === 'hip'
      const p = at && this.place(at)
      let h = this.held[b]
      if (!h || (p && h.seen < 0.05)) { if (!p) continue; h = this.held[b] = { ...p, press: 0, seen: h?.seen ?? 0 } }
      if (p) { h.x += (p.x - h.x) * ease(30); h.y += (p.y - h.y) * ease(30) }
      h.press += ((at?.down ? 1 : 0) - h.press) * ease(60)
      h.seen += ((at && (hand || at.down) ? 1 : 0) - h.seen) * ease(90)
      if (h.seen < 0.02) continue
      const r = u * (hand ? 0.05 + 0.024 * h.press : 0.045)
      const color = this.color(b)
      const pore = toNumber(shade(this.outfit[b].color, -0.35))
      if (hand && h.press > 0.05) g.lineStyle(u * 0.013, 0xffffff, 0.9 * h.press * h.seen).strokeCircle(h.x, h.y, r * 1.6)
      g.fillStyle(DARK, 0.95 * h.seen).fillRoundedRect(h.x - r * 1.14, h.y - r * 1.14, r * 2.28, r * 2.28, r * 0.55)
      g.fillStyle(color, (0.5 + 0.5 * h.press) * h.seen).fillRoundedRect(h.x - r, h.y - r, r * 2, r * 2, r * 0.45)
      g.fillStyle(pore, 0.8 * h.seen)
      for (const [x, y, q] of [[-0.5, -0.45, 0.16], [0.42, -0.55, 0.11], [0.55, 0.3, 0.15], [-0.55, 0.42, 0.11], [0.05, 0.6, 0.14], [0, 0, 0.12]]) g.fillCircle(h.x + x * r, h.y + y * r, q * r)
    }
  }

  private color(b: Brush): number { return toNumber(this.outfit[b].color) }

  private place(p: { x: number; y: number }): { x: number; y: number } { return { x: p.x * this.scale.width, y: p.y * this.scale.height } }

  private layout(): void {
    const { width: w, height: h } = this.scale
    this.hero.size = this.party ? Math.min(h * 0.25, w * 0.34) : h * tall(w / h)
    this.hero.setPosition(w * 0.5, h * (this.party ? 0.97 : HERO.floor))
    this.showCard()
  }

  /** Sombra suave detrás del personaje: se distingue aunque el cuadro esté lleno de color. */
  private drawHalo(): void {
    const g = this.halo.clear()
    if (this.party) return
    const s = this.hero.size
    const x = this.hero.x + this.hero.spots.hip.x
    for (let i = 0; i < 7; i++) g.fillStyle(DARK, 0.1).fillEllipse(x, this.hero.y - s * 0.46, s * (0.96 - i * 0.07), s * (1.2 - i * 0.07))
    if (!this.pulse) return
    // Luz que late con la música: crece y mengua poco a poco, sin destellos.
    const color = this.color('hip')
    for (let i = 0; i < 4; i++) g.fillStyle(color, 0.05 + 0.06 * this.pulse).fillEllipse(x, this.hero.y, s * (0.8 + 0.25 * this.pulse - i * 0.14), s * (0.2 + 0.06 * this.pulse - i * 0.035))
    g.lineStyle(s * 0.012, color, 0.25 + 0.45 * this.pulse).strokeEllipse(x, this.hero.y, s * (0.8 + 0.25 * this.pulse), s * (0.2 + 0.06 * this.pulse))
  }

  /** Dos flechas que rodean sus pies: «date una vuelta», sin tener que leer. */
  private drawInvite(ms: number): void {
    const g = this.ring.clear()
    this.invite = Math.max(0, Math.min(1, this.invite + (this.inviting && !this.hint && !this.charging ? ms : -ms * 2) / 700))
    if (!this.invite || this.party) return
    const s = this.hero.size
    const [cx, cy] = [this.hero.x + this.hero.spots.hip.x, this.hero.y - s * 0.02]
    const at = (a: number, k = 1) => ({ x: cx + s * 0.44 * k * Math.cos(a), y: cy + s * 0.12 * k * Math.sin(a) })
    const start = this.clock * 2.2
    for (const [width, color, alpha] of [[0.075, DARK, 0.7], [0.04, SUN, 1]]) {
      for (const half of [0, Math.PI]) {
        const pts = Array.from({ length: 15 }, (_, i) => at(start + half + (i / 14) * 2.1))
        g.lineStyle(s * width, color, alpha * this.invite).beginPath().moveTo(pts[0].x, pts[0].y)
        for (const p of pts) g.lineTo(p.x, p.y)
        g.strokePath()
        const [tip, out, into] = [at(start + half + 2.6), at(start + half + 2.05, 1.24), at(start + half + 2.05, 0.76)]
        g.fillStyle(color, alpha * this.invite).fillTriangle(tip.x, tip.y, out.x, out.y, into.x, into.y)
      }
    }
  }

  private drawCharge(ms: number): void {
    this.charge += (this.charging - this.charge) * (1 - Math.exp(-ms / 90))
    if (this.charge < 0.03 || this.party) return
    const g = this.ring
    const s = this.hero.size
    const [cx, cy] = [this.hero.x + this.hero.spots.hip.x, this.hero.y - s * 0.02]
    const n = Math.max(2, Math.round(40 * this.charge))
    for (const [width, color, alpha] of [[0.075, DARK, 0.7], [0.045, this.color('hip'), 1]]) {
      g.lineStyle(s * width, color, alpha).beginPath()
      for (let i = 0; i <= n; i++) {
        const a = Math.PI / 2 + (i / n) * this.charge * Math.PI * 2
        const [x, y] = [cx + s * 0.4 * Math.cos(a), cy + s * 0.11 * Math.sin(a)]
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.strokePath()
    }
  }

  /** Bote que se llena con los colores que lleva puestos. Arriba, lo que falta de canción. */
  private drawMeter(): void {
    const { width: w, height: h } = this.scale
    const g = this.meter.clear()
    const b = this.bar.clear()
    if (this.party || this.posing) return
    const bw = Math.min(w, h) * 0.06
    const bh = h * 0.5
    const x = w - bw * 1.45
    const y = h * 0.2
    const pad = bw * 0.16
    g.fillStyle(DARK, 0.72).fillRoundedRect(x, y, bw, bh, bw * 0.4)
    const colors = Object.keys(this.outfit).map((k) => this.color(k as Brush))
    const step = (bh - pad * 2) / colors.length
    const lit = this.fillShown * colors.length
    colors.forEach((c, i) => {
      const k = Phaser.Math.Clamp(lit - i, 0, 1)
      if (k > 0.02) g.fillStyle(c, 1).fillRoundedRect(x + pad, y + bh - pad - (i + k) * step + 2, bw - pad * 2, Math.max(2, k * step - 3), Math.min(bw * 0.18, k * step * 0.4))
    })
    g.lineStyle(Math.max(2, bw * 0.07), 0xffffff, 0.85).strokeRoundedRect(x, y, bw, bh, bw * 0.4)
    if (!this.time01) return // con música propia no se sabe cuánto falta
    b.fillStyle(DARK, 0.6).fillRect(0, 0, w, h * 0.014)
    b.fillStyle(0xffffff, 0.95).fillRect(0, 0, w * this.time01, h * 0.014)
  }

  private showCard(): void {
    const { box, frame, rig, arrow } = this.card
    this.hero.setAlpha(this.hint ? 0.25 : 1)
    if (!this.hint) { box.setVisible(false); return }
    const { width: w, height: h } = this.scale
    const s = Math.min(h * 0.74, w * 0.6)
    const appear = !box.visible
    box.setVisible(true).setPosition(w * 0.5, h * 0.5)
    frame.clear()
    frame.lineStyle(s * 0.07, SUN, 0.16).strokeRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    frame.fillStyle(0x0b0b16, 0.94).fillRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    frame.lineStyle(s * 0.018, SUN, 1).strokeRoundedRect(-s / 2, -s / 2, s, s, s * 0.14)
    rig.size = s * 0.66
    rig.setPosition(0, s * 0.35).setScale(1).play('walk').happy = true
    arrow.clear()
    if (appear) this.tweens.add({ targets: box, scale: { from: 0.6, to: 1 }, duration: 320, ease: 'Back.easeOut' })
  }

  /** Cómo volver: el personaje pequeño camina en la dirección que toca, con una flecha grande. */
  private animateHint(): void {
    if (!this.hint) return
    const { rig, arrow } = this.card
    const s = rig.size / 0.66
    const k = Phaser.Math.Easing.Sine.InOut(Math.min(1, ((this.clock / 2.2) % 1) * 1.35))
    arrow.clear()
    if (this.hint === 'stepBack' || this.hint === 'nobody') { rig.setScale(1.25 - 0.6 * k).setPosition(0, s * (0.42 - 0.2 * k)); return }
    const dir = this.hint === 'moveLeft' ? -1 : 1
    rig.setScale(0.85).setPosition(dir * s * (-0.3 + 0.3 * k), s * 0.24)
    const y = s * 0.38
    const x = dir * s * 0.12
    arrow.lineStyle(s * 0.035, SUN, 1).lineBetween(-x * 1.4, y, x, y)
    arrow.fillStyle(SUN, 1).fillTriangle(x + dir * s * 0.1, y, x, y - s * 0.055, x, y + s * 0.055)
  }
}
