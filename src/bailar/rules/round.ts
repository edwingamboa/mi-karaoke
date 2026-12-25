import { Emitter } from '../../shared/events'
import type { Movement } from '../body/types'
import { RULES, type RulesConfig } from './config'

export interface RulesEvents {
  /** Baile libre. */
  free: { remaining: number }
  rest: { seconds: number }
  /** Fiesta final: los últimos segundos. */
  finale: { seconds: number }
  challenge: { move: Movement; goal: number }
  progress: { move: Movement; count: number; goal: number }
  completed: { move: Movement }
  /** Se acabó el tiempo del reto. No es un fallo: se sigue bailando. */
  passed: { move: Movement }
  star: { total: number; gained: number; reason: 'energy' | 'challenge' }
  tick: { elapsed: number; duration: number }
  finished: { stars: number; challenges: number }
}

type Phase = { kind: 'free' | 'rest' | 'finale'; left: number } | { kind: 'challenge'; left: number; move: Movement; count: number }

/** Una ronda. Solo avanza con update(): en pausa, basta con no llamarlo. */
export class Round extends Emitter<RulesEvents> {
  stars = 0
  challenges = 0
  elapsed = 0
  done = false
  private energyBank = 0
  private step = 0
  private phase: Phase
  private program: (Movement | 'rest')[]

  /** variant: qué programa de retos toca (se da la vuelta solo). */
  constructor(readonly duration: number, variant = 0, private cfg: RulesConfig = RULES) {
    super()
    this.program = cfg.programs[variant % cfg.programs.length]
    this.phase = { kind: 'free', left: cfg.warmup }
  }

  get challenge(): Movement | null { return this.phase.kind === 'challenge' ? this.phase.move : null }

  start(): void { this.emit('free', { remaining: this.duration }) }

  update(dt: number, energy: number): void {
    if (this.done || dt <= 0) return
    this.elapsed += dt
    this.emit('tick', { elapsed: Math.min(this.elapsed, this.duration), duration: this.duration })
    if (energy >= this.cfg.minEnergy) {
      this.energyBank += energy * dt * (this.phase.kind === 'finale' ? this.cfg.finaleBoost : 1)
      if (this.energyBank >= this.cfg.energyPerStar) { this.energyBank -= this.cfg.energyPerStar; this.addStars(1, 'energy') }
    }
    if (this.elapsed >= this.duration) { this.finish(); return }
    this.phase.left -= dt
    if (this.phase.left > 0) return
    if (this.phase.kind !== 'challenge') { this.nextStep(); return }
    const { move, count } = this.phase
    this.emit('passed', { move })
    if (count > 0) this.addStars(this.cfg.starsForTrying, 'challenge')
    this.free()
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
    if (remaining <= this.cfg.finale + 0.01) {
      this.phase = { kind: 'finale', left: Infinity }
      this.emit('finale', { seconds: remaining })
      return
    }
    if (remaining < this.cfg.finale + this.cfg.minForChallenge) {
      this.phase = { kind: 'free', left: remaining - this.cfg.finale }
      this.emit('free', { remaining })
      return
    }
    const next = this.program[this.step++ % this.program.length]
    if (next === 'rest') {
      this.phase = { kind: 'rest', left: this.cfg.rest }
      this.emit('rest', { seconds: this.cfg.rest })
    } else {
      this.phase = { kind: 'challenge', left: Math.min(this.cfg.challengeMax, remaining - this.cfg.freeBetween - this.cfg.minFinale), move: next, count: 0 }
      this.emit('challenge', { move: next, goal: this.cfg.goals[next] })
    }
  }
}
