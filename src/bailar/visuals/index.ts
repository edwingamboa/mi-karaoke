import Phaser from 'phaser'
import type { Body } from '../body'
import type { Baseline, Brush, Sponge } from '../body/types'
import type { BadgeId } from '../rules/badges'
import type { Painting } from '../rules/painting'
import type { CharacterId } from './characters'
import { DanceScene, headLine, hipLine } from './DanceScene'
import { asleep, makeOutfit, type PaletteId } from './outfit'
import { Painter } from './Painter'
import { pickStrokes, type StrokeChoice } from './strokes'
import { STAND, fromBody, type RigPose } from './pose'

/** Más resolución se nota poco a 2 m y cuesta fps. */
const MAX_DPR = 1.5
/** Lado mayor del cuadro. La pintura es suave: más no se nota. */
const PAINT_SIZE = 900
/** Con música propia puede durar horas: se quedan los últimos. */
const MAX_COLLAGES = 12

/** Módulo visuals: escucha a body y a rules, y pinta. No decide nada del juego. */
export class Visuals {
  readonly ready: Promise<void>
  private game: Phaser.Game
  private scene = new DanceScene()
  private pose: RigPose = STAND
  private off: (() => void)[] = []
  private painter = new Painter()
  /** La partida en marcha: dice dónde cae cada esponja. */
  private painting: Painting | null = null
  /** Los cuadros de esta partida, para el final, con las insignias ganadas en cada uno. */
  collages: { shot: HTMLCanvasElement; badges: readonly BadgeId[] }[] = []

  constructor(private parent: HTMLElement, body: Body) {
    const dpr = Math.min(devicePixelRatio || 1, MAX_DPR)
    const size = () => [Math.max(2, Math.round(parent.clientWidth * dpr)), Math.max(2, Math.round(parent.clientHeight * dpr))] as const
    const [width, height] = size()
    parent.append(this.painter.canvas)
    this.scene.onLand = (dab, wait) => this.painter.add(dab, wait)
    this.scene.onStep = (ms) => this.painter.step(ms)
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

    body.on('frame', ({ frame, baseline, energy }) => {
      if (!this.scene.hero) return
      this.scene.setEnergy(energy)
      if (frame.points && baseline) this.setPose(frame.points, frame.aspect, baseline)
    })
    body.on('turning', () => { if (this.scene.hero) this.scene.spin() }) // a la vez que la persona; el cuadro cambia al terminar
    body.on('sponges', (all) => {
      if (!this.scene.hero || !this.painting) return
      const at: Parameters<DanceScene['setSponges']>[0] = {}
      for (const [b, s] of Object.entries(all) as [Brush, Sponge | null][]) if (s && this.painting.active(b)) at[b] = { ...this.painting.place(b, s), down: s.down }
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

  private setPose(...[points, aspect, b]: [Parameters<typeof fromBody>[0], number, Baseline]): void {
    this.pose = fromBody(points, aspect, b, this.pose)
    this.scene.setPose(this.pose)
  }

  wake(): void { this.awake = true; this.game.loop.wake() }
  sleep(): void { this.awake = false; this.game.loop.sleep() }

  /** Hace falta antes de crear la partida: el cuadro tiene la forma del hueco que haya. */
  get aspect(): number { return this.parent.clientWidth / Math.max(1, this.parent.clientHeight) || 1 }

  /** Altura de la cadera del personaje en el cuadro. */
  get hipLine(): number { return hipLine(this.aspect) }

  get headLine(): number { return headLine(this.aspect) }

  setTime(v: number): void { this.scene.setTime(v) }
  /** Sin cámara por un momento: el personaje baila solo en vez de quedarse tieso. */
  setStalled(on: boolean): void { if (on && this.scene.hero) this.scene.setPose(null) }
  /** 0–1: el golpe de la música. */
  setPulse(v: number): void { this.scene.pulse = v }

  /** Conecta una partida nueva y suelta la anterior. */
  attach(painting: Painting, palette: PaletteId, character: CharacterId, mine: readonly string[] = [], stroke: StrokeChoice = 'random'): void {
    this.off.forEach((f) => f())
    this.painting = painting
    this.pose = STAND
    this.collages = []
    this.dropFlying()
    const s = this.scene
    const k = PAINT_SIZE / Math.max(1, this.aspect)
    this.painter.resize(Math.round(k * this.aspect), Math.round(k))
    this.dim(false)
    s.reset()
    s.setCharacter(character)
    let outfit = makeOutfit(palette, Math.random, mine)
    this.off = [
      painting.on('picture', () => {
        s.setSponges({})
        s.setCharge(0)
        outfit = makeOutfit(palette, Math.random, mine)
        this.painter.setOutfit(outfit, pickStrokes(stroke))
        this.painter.wipe()
        s.wear(outfit, asleep(outfit, (b) => !painting.active(b)))
      }),
      painting.on('badge', () => s.setCharge(0)),
      painting.on('completed', ({ badges }) => this.keep(badges, true)),
      painting.on('dab', (d) => s.paint(d)),
      painting.on('fill', (v) => s.setFill(v)),
      painting.on('full', () => s.inviteTurn()),
      painting.on('finished', ({ keep, badges }) => {
        if (keep) this.keep(badges, false)
        this.dim(true)
        this.dropFlying()
        s.wear(outfit) // para la fiesta, con todos sus colores
        s.setParty()
      }),
    ]
  }

  private dim(on: boolean): void { this.painter.canvas.classList.toggle('off', on) }

  private dropFlying(): void { this.parent.querySelectorAll('.flying').forEach((e) => e.remove()) }

  /** Guarda el collage. Entre cuadros, además, se le ve irse a la esquina mientras ya se pinta el nuevo. */
  private keep(badges: readonly BadgeId[], fly: boolean): void {
    const shot = this.painter.snapshot()
    this.collages.push({ shot, badges })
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
