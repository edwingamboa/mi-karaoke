import { Emitter } from '../../shared/events'
import type { Movement } from '../body/types'
import { RULES, type RulesConfig } from './config'

export interface RulesEvents {
  /** Baile libre. */
  free: { remaining: number }
  rest: { seconds: number }
  challenge: { move: Movement; goal: number }
  progress: { move: Movement; count: number; goal: number }
  completed: { move: Movement }
  /** Se acabó el tiempo del reto. No es un fallo: se sigue bailando. */
  passed: { move: Movement }
  star: { total: number; gained: number; reason: 'energy' | 'challenge' }
  tick: { elapsed: number; duration: number }
  finished: { stars: number; challenges: number }
}

type Phase = { kind: 'free' | 'rest'; left: number } | { kind: 'challenge'; left: number; move: Movement; count: number }

/** Una ronda. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Round extends Emitter<RulesEvents> {
  stars = 0
  challenges = 0
  elapsed = 0
  done = false
  private energyBank = 0
  private step = 0
  private phase: Phase

  constructor(readonly duration: number, private cfg: RulesConfig = RULES) {
    super()
    this.phase = { kind: 'free', left: cfg.warmup }
  }

  get challenge(): Movement | null { return this.phase.kind === 'challenge' ? this.phase.move : null }

  start(): void { this.emit('free', { remaining: this.duration }) }

  update(dt: number, energy: number): void {
    if (this.done || dt <= 0) return
    this.elapsed += dt
    this.emit('tick', { elapsed: Math.min(this.elapsed, this.duration), duration: this.duration })
    if (energy >= this.cfg.minEnergy) {
      this.energyBank += energy * dt
      if (this.energyBank >= this.cfg.energyPerStar) { this.energyBank -= this.cfg.energyPerStar; this.addStars(1, 'energy') }
    }
    if (this.elapsed >= this.duration) { this.finish(); return }
    this.phase.left -= dt
    if (this.phase.left > 0) return
    if (this.phase.kind === 'challenge') { this.emit('passed', { move: this.phase.move }); this.free() } else this.nextStep()
  }

  move(m: Movement): void {
    const p = this.phase
    if (this.done || p.kind !== 'challenge' || p.move !== m) return
    p.count++
    const goal = this.cfg.goals[m]
    this.emit('progress', { move: m, count: p.count, goal })
    if (p.count < goal) return
    this.challenges++
    this.emit('completed', { move: m })
    this.addStars(this.cfg.starsPerChallenge, 'challenge')
    this.free()
  }

  finish(): void {
    if (this.done) return
    this.done = true
    this.stars = Math.max(this.stars, this.cfg.minStars)
    this.emit('finished', { stars: this.stars, challenges: this.challenges })
  }

  private addStars(gained: number, reason: 'energy' | 'challenge'): void {
    this.stars += gained
    this.emit('star', { total: this.stars, gained, reason })
  }

  private free(): void {
    this.phase = { kind: 'free', left: this.cfg.freeBetween }
    this.emit('free', { remaining: this.duration - this.elapsed })
  }

  private nextStep(): void {
    const remaining = this.duration - this.elapsed
    if (remaining < this.cfg.minForChallenge) { this.phase = { kind: 'free', left: Infinity }; return }
    const next = this.cfg.program[this.step++ % this.cfg.program.length]
    if (next === 'rest') {
      this.phase = { kind: 'rest', left: this.cfg.rest }
      this.emit('rest', { seconds: this.cfg.rest })
    } else {
      this.phase = { kind: 'challenge', left: this.cfg.challengeMax, move: next, count: 0 }
      this.emit('challenge', { move: next, goal: this.cfg.goals[next] })
    }
  }
}
