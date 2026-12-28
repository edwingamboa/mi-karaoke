import Phaser from 'phaser'
import type { Body } from '../body'
import type { Baseline } from '../body/types'
import type { Dab, Painting } from '../rules/painting'
import type { CharacterId } from './characters'
import { DanceScene, hipLine } from './DanceScene'
import { makeOutfit, type PaletteId } from './outfit'
import { Painter } from './Painter'
import { STAND, fromBody, type RigPose } from './pose'

/** Más resolución se nota poco a 2 m y cuesta fps. */
const MAX_DPR = 1.5
/** Lado mayor del cuadro. La pintura es suave: más no se nota. */
const PAINT_SIZE = 900
/** Con música propia puede durar horas: se quedan los últimos. */
const MAX_COLLAGES = 12
/** Lo que tarda el personaje en completar los huecos. */
const REST_MS = 1500

/** Módulo visuals: escucha a body y a rules, y pinta. No decide nada del juego. */
export class Visuals {
  readonly ready: Promise<void>
  private game: Phaser.Game
  private scene = new DanceScene()
  private pose: RigPose = STAND
  private off: (() => void)[] = []
  private painter = new Painter()
  /** Los cuadros de esta partida, para el final. */
  collages: HTMLCanvasElement[] = []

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
    body.on('movement', (m) => { if (m === 'spin' && this.scene.hero) this.scene.spin() })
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

  setTime(v: number): void { this.scene.setTime(v) }
  /** Sin cámara por un momento: el personaje baila solo en vez de quedarse tieso. */
  setStalled(on: boolean): void { if (on && this.scene.hero) this.scene.setPose(null) }
  /** 0–1: el golpe de la música. */
  setPulse(v: number): void { this.scene.pulse = v }

  /** Conecta una partida nueva y suelta la anterior. */
  attach(painting: Painting, palette: PaletteId, character: CharacterId, mine: readonly string[] = []): void {
    this.off.forEach((f) => f())
    this.pose = STAND
    this.collages = []
    this.dropFlying()
    const s = this.scene
    const k = PAINT_SIZE / Math.max(1, this.aspect)
    this.painter.resize(Math.round(k * this.aspect), Math.round(k))
    this.painter.canvas.classList.remove('off')
    s.reset()
    s.setCharacter(character)
    this.off = [
      painting.on('picture', ({ number }) => {
        if (number > 1) this.keep(true)
        const outfit = makeOutfit(palette, Math.random, mine)
        this.painter.setOutfit(outfit)
        this.painter.wipe()
        s.wear(outfit)
        s.begin()
      }),
      painting.on('dab', (d) => s.launch(d)),
      painting.on('fill', (v) => s.setFill(v)),
      painting.on('guide', (g) => s.setGuide(g)),
      painting.on('completed', ({ rest }) => { this.complete(rest); s.celebrate() }),
      painting.on('finished', ({ keep }) => {
        s.landAll() // la luz que iba en camino también es suya
        if (keep) this.keep(false)
        this.painter.canvas.classList.add('off')
        this.dropFlying()
        s.setParty()
      }),
    ]
  }

  private complete(rest: Dab[]): void {
    const order = rest.map((d) => ({ d, k: Math.random() })).sort((a, b) => a.k - b.k)
    order.forEach(({ d }, i) => this.painter.add(d, 250 + (i / order.length) * REST_MS, true))
  }

  private dropFlying(): void { this.parent.querySelectorAll('.flying').forEach((e) => e.remove()) }

  /** Guarda el collage. Entre cuadros, además, se le ve irse a la esquina. */
  private keep(fly: boolean): void {
    const shot = this.painter.snapshot()
    this.collages.push(shot)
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
