import Phaser from 'phaser'
import type { Body } from '../body'
import type { Baseline } from '../body/types'
import type { Round } from '../rules/round'
import { DanceScene } from './DanceScene'
import { STAND, fromBody, type RigPose } from './pose'

/** Más resolución se nota poco a 2 m y cuesta fps. */
const MAX_DPR = 1.5

/** Módulo visuals: escucha a body y a rules, y pinta. No decide nada del juego. */
export class Visuals {
  readonly ready: Promise<void>
  private game: Phaser.Game
  private scene = new DanceScene()
  private pose: RigPose = STAND
  private off: (() => void)[] = []

  constructor(parent: HTMLElement, body: Body) {
    const dpr = Math.min(devicePixelRatio || 1, MAX_DPR)
    const size = () => [Math.max(2, Math.round(parent.clientWidth * dpr)), Math.max(2, Math.round(parent.clientHeight * dpr))] as const
    const [width, height] = size()
    this.game = new Phaser.Game({
      type: Phaser.AUTO, backgroundColor: '#05050a', banner: false,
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
    body.on('presence', ({ visible, hint }) => {
      if (!this.scene.hero) return
      this.scene.setHint(visible ? null : (hint ?? 'nobody'))
      if (!visible) this.scene.setPose(null)
    })
    body.on('movement', (m) => { if (this.awake) this.scene.react(m) })
    body.on('stats', () => { body.renderFps = this.awake ? this.game.loop.actualFps : 60 })
  }

  private awake = false

  private setPose(...[points, aspect, b]: [Parameters<typeof fromBody>[0], number, Baseline]): void {
    this.pose = fromBody(points, aspect, b, this.pose)
    this.scene.setPose(this.pose)
  }

  wake(): void { this.awake = true; this.game.loop.wake() }
  sleep(): void { this.awake = false; this.game.loop.sleep() }

  /** Conecta una ronda nueva y suelta la anterior. */
  attach(round: Round): void {
    this.off.forEach((f) => f())
    this.pose = STAND
    const s = this.scene
    s.reset()
    this.off = [
      round.on('challenge', ({ move, goal }) => s.setChallenge(move, goal)),
      round.on('rest', () => s.setChallenge('rest')),
      round.on('finale', () => s.setFinale()),
      round.on('free', () => s.setChallenge(null)),
      round.on('progress', ({ count }) => s.setProgress(count)),
      round.on('completed', () => s.celebrate()),
      round.on('star', ({ total, gained }) => s.addStar(total, gained)),
      round.on('tick', ({ elapsed, duration }) => s.setTime(elapsed / duration)),
      round.on('finished', () => s.setParty()),
    ]
  }
}
