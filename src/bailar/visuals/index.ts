import Phaser from 'phaser'
import type { Body } from '../body'
import type { Brush, Sponge } from '../body/types'
import type { Change } from '../rules/changes'
import type { BadgeId } from '../rules/badges'
import type { Painting } from '../rules/painting'
import { Celebration } from './celebrate'
import type { CharacterId } from './characters'
import { DanceScene } from './DanceScene'
import { asleep, makeOutfit, type Outfit, type PaletteId } from './outfit'
import { Painter } from './Painter'
import { pickStrokes, type StrokeChoice } from './strokes'

/** Más resolución se nota poco a 2 m y cuesta fps. */
const MAX_DPR = 1.5
/** Lado mayor del cuadro. La pintura es suave: más no se nota. */
const PAINT_SIZE = 900
/** Con música propia puede durar horas: se quedan los últimos. */
const MAX_COLLAGES = 12

/** Un cuadro terminado. outfit = los colores con los que acabó; pose = el personaje en la pose final, sin fondo y del mismo tamaño. */
export interface Collage { shot: HTMLCanvasElement; badges: readonly BadgeId[]; outfit: Outfit; pose?: HTMLCanvasElement }

/** Módulo visuals: escucha a body y a rules, y pinta. No decide nada del juego. */
export class Visuals {
  readonly ready: Promise<void>
  private game: Phaser.Game
  private scene = new DanceScene()
  private off: (() => void)[] = []
  private painter = new Painter()
  private celebration = new Celebration(this.painter.canvas)
  /** La partida en marcha: dice dónde cae cada esponja. */
  private painting: Painting | null = null
  /** Los cuadros de esta partida, para el final, con las insignias ganadas en cada uno. */
  collages: Collage[] = []

  constructor(private parent: HTMLElement, body: Body) {
    const dpr = Math.min(devicePixelRatio || 1, MAX_DPR)
    const size = () => [Math.max(2, Math.round(parent.clientWidth * dpr)), Math.max(2, Math.round(parent.clientHeight * dpr))] as const
    const [width, height] = size()
    parent.append(this.painter.canvas)
    this.scene.onLand = (dab, wait) => this.painter.add(dab, wait)
    this.scene.onStep = (ms) => { this.painter.step(ms); this.celebration.step(ms) }
    this.game = new Phaser.Game({
      type: Phaser.AUTO, transparent: true, // detrás está el lienzo del cuadro
      banner: false,
      audio: { noAudio: true }, input: { keyboard: false, mouse: false, touch: false },
      scale: { parent, mode: Phaser.Scale.NONE, width, height, zoom: 1 / dpr },
      scene: this.scene,
    })
    this.ready = new Promise((ok) => this.game.events.once(Phaser.Core.Events.READY, () => {
      const wait = () => (this.scene.hero ? ok() : void setTimeout(wait, 30))
      wait()
    }))
    void this.ready.then(() => {
      new ResizeObserver(() => { if (parent.clientWidth && parent.clientHeight) this.game.scale.resize(...size()) }).observe(parent)
      this.sleep()
    })

    body.on('frame', ({ energy }) => { if (this.scene.hero) this.scene.setEnergy(energy) })
    body.on('pose', (p) => { if (this.scene.hero) this.scene.setPose(p) })
    body.on('turning', () => { if (this.scene.hero) this.scene.spin() }) // a la vez que la persona; el cuadro cambia al terminar
    body.on('sponges', (all) => {
      if (!this.scene.hero || !this.painting) return
      const at: Parameters<DanceScene['setSponges']>[0] = {}
      for (const [b, s] of Object.entries(all) as [Brush, Sponge | null][]) if (s && this.painting.active(b)) at[b] = { ...this.painting.place(s), down: s.down }
      this.scene.setSponges(at)
    })
    body.on('charge', ({ kind, power }) => { if (this.scene.hero) this.scene.setCharge(this.painting?.earned.includes(kind) ? 0 : power) })
    body.on('presence', ({ visible, hint }) => {
      if (!this.scene.hero) return
      this.scene.setHint(visible ? null : (hint ?? 'nobody'))
      if (!visible) this.scene.setPose(null)
    })
    body.on('stats', () => { body.renderFps = this.awake ? this.game.loop.actualFps : 60 })
  }

  private awake = false

  wake(): void { this.awake = true; this.game.loop.wake() }
  sleep(): void { this.awake = false; this.game.loop.sleep() }

  /** Hace falta antes de crear la partida: el cuadro tiene la forma del hueco que haya. */
  get aspect(): number { return this.parent.clientWidth / Math.max(1, this.parent.clientHeight) || 1 }

  setTime(v: number): void { this.scene.setTime(v) }
  /** Sin cámara por un momento: el personaje baila solo en vez de quedarse tieso. */
  setStalled(on: boolean): void { if (on && this.scene.hero) this.scene.setPose(null) }
  /** 0–1: el golpe de la música. */
  setPulse(v: number): void { this.scene.pulse = v }

  /** Conecta una partida nueva y suelta la anterior. */
  attach(painting: Painting, palette: PaletteId, character: CharacterId, mine: readonly string[] = [], stroke: StrokeChoice = 'random'): void {
    this.off.forEach((f) => f())
    this.painting = painting
    this.collages = []
    this.dropFlying()
    this.celebration.clear()
    const s = this.scene
    const k = PAINT_SIZE / Math.max(1, this.aspect)
    this.painter.resize(Math.round(k * this.aspect), Math.round(k))
    this.dim(false)
    s.reset()
    s.setCharacter(character)
    let outfit = makeOutfit(palette, Math.random, mine)
    /** En gris, lo que no pinta en este reto. */
    const wear = () => s.wear(outfit, asleep(outfit, (b) => !painting.active(b)))
    /** Colores y esponjas nuevos. */
    const dress = () => {
      outfit = makeOutfit(palette, Math.random, mine)
      this.painter.setOutfit(outfit, pickStrokes(stroke))
      wear()
    }
    const change = ({ colors, challenge }: Change) => { if (colors) dress(); else if (challenge) wear() }
    this.off = [
      painting.on('picture', (e) => {
        s.setSponges({})
        s.setCharge(0)
        change(e.change)
        this.painter.wipe()
        this.celebration.clear()
      }),
      painting.on('badge', (e) => {
        s.setCharge(0)
        this.celebration.play(e.id, e.trick, outfit) // con los colores de antes
        change(e.change)
      }),
      painting.on('completed', ({ badges }) => this.keep(badges, outfit, true)),
      painting.on('dab', (d) => s.paint(d)),
      painting.on('fill', (v) => s.setFill(v)),
      painting.on('full', () => s.inviteTurn()),
      painting.on('finished', ({ keep, badges }) => {
        if (keep) this.keep(badges, outfit, false)
        this.celebration.clear()
        this.dropFlying()
        s.wear(outfit) // para la pose y la fiesta, con todos sus colores
        s.setPosing(1)
      }),
    ]
  }

  /** Cuenta atrás de la pose final, de 1 a 0. */
  setPosing(left: number): void { this.scene.setPosing(left) }

  /** Le pone a cada cuadro el personaje en la postura de ahora. */
  async shootPose(): Promise<void> {
    const all = this.collages
    if (!all.length) return
    const { width, height } = all[0].shot
    const poses = await this.scene.takePhotos(all.map((c) => c.outfit), width, height)
    all.forEach((c, i) => { c.pose = poses[i] })
  }

  /** Fiesta del final, detrás de los cuadros. */
  party(): void { this.dim(true); this.scene.setParty() }

  private dim(on: boolean): void { this.painter.canvas.classList.toggle('off', on) }

  private dropFlying(): void { this.parent.querySelectorAll('.flying').forEach((e) => e.remove()) }

  /** Guarda el collage. Entre cuadros, además, se le ve irse a la esquina mientras ya se pinta el nuevo. */
  private keep(badges: readonly BadgeId[], outfit: Outfit, fly: boolean): void {
    const shot = this.painter.snapshot()
    this.collages.push({ shot, badges, outfit })
    if (this.collages.length > MAX_COLLAGES) this.collages.shift()
    if (!fly) return
    const old = document.createElement('canvas')
    old.width = shot.width
    old.height = shot.height
    old.getContext('2d')!.drawImage(shot, 0, 0)
    old.className = 'flying'
    // En la esquina solo queda el último; los demás esperan al final.
    this.dropFlying()
    this.painter.canvas.after(old)
  }
}
