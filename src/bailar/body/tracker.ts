import type { Emitter } from '../../shared/events'
import { AccentDetector } from './accents'
import { BrushTracker } from './brushes'
import { Copier } from './copy'
import { Calibration } from './calibration'
import { DETECTION, type DetectionConfig } from './config'
import { EnergyMeter } from './energy'
import { PoseSmoother, snapshot } from './geometry'
import { MovementDetector } from './movements'
import { Presence } from './presence'
import { TrickDetector } from './tricks'
import type { BodyEvents, PoseFrame } from './types'

/** Lógica pura: poses → calibración, presencia, movimientos y energía. Sin cámara ni DOM. */
export class BodyTracker {
  private smoother: PoseSmoother
  private energy: EnergyMeter
  private presence: Presence
  private calibration: Calibration | null = null
  private detector: MovementDetector | null = null
  private brushes: BrushTracker | null = null
  get sponges(): BrushTracker['sponges'] | null { return this.brushes?.sponges ?? null }
  private copier: Copier | null = null
  private tricks: TrickDetector
  private accents: AccentDetector
  private charge = 0
  /** Ancho / alto del cuadro que se pinta. */
  canvas = 1.2
  /** Ya avisó de esta vuelta. */
  private half = false

  constructor(private out: Emitter<BodyEvents>, private cfg: DetectionConfig = DETECTION) {
    this.smoother = new PoseSmoother(cfg.smoothing.tauMs)
    this.energy = new EnergyMeter(cfg.energy)
    this.presence = new Presence(cfg.presence)
    this.tricks = new TrickDetector(cfg)
    this.accents = new AccentDetector(cfg.accents)
  }

  startCalibration(): void {
    this.calibration = new Calibration(this.cfg.calibration)
    this.detector = null
    this.brushes = null
    this.copier = null
    this.tricks.reset()
    this.accents.reset()
  }

  push(raw: PoseFrame): void {
    const f = this.smoother.push(raw)

    if (this.calibration) {
      const hint = this.presence.check(f, true)
      const base = this.calibration.push(f, hint === null)
      this.out.emit('calibration', { progress: this.calibration.progress, hint })
      if (base) {
        this.calibration = null
        this.detector = new MovementDetector(base, this.cfg)
        this.brushes = new BrushTracker(base, this.cfg.brushes)
        this.copier = new Copier(base, this.cfg.figure)
        this.energy = new EnergyMeter(this.cfg.energy)
        this.presence = new Presence(this.cfg.presence)
        this.presence.visible = true
        this.presence.hint = null
        this.out.emit('calibrated', base)
      }
    } else if (this.detector) {
      const wasVisible = this.presence.visible
      if (this.presence.update(f)) {
        if (wasVisible && !this.presence.visible) { this.detector.lost(); this.brushes?.reset(); this.tricks.reset(); this.accents.reset() }
        this.out.emit('presence', { visible: this.presence.visible, hint: this.presence.hint })
      }
      if (this.presence.visible) {
        const moves = this.detector.update(f)
        const copier = this.copier!
        copier.canvas = this.canvas
        if (f.points) this.out.emit('pose', copier.update(f, this.detector.baseline))
        for (const m of moves) this.out.emit('movement', m)
        // Girando no se pinta: el cuadro queda como estaba.
        const { turning } = this.detector
        if (turning) { this.brushes!.reset(); this.tricks.reset(); this.accents.reset() } else {
          for (const t of this.brushes!.update(f, this.detector.baseline, copier.spots)) this.out.emit('throw', t)
          for (const a of this.accents.update(f, this.detector.baseline)) this.out.emit('accent', a)
          const { measures } = this.detector
          if (measures) for (const t of this.tricks.update(f, measures, this.detector.baseline, moves)) this.out.emit('trick', { ...t, x: copier.spots.hip.x })
        }
        const half = turning && Math.abs(this.detector.measures?.turned ?? 0) > 180
        if (half && !this.half) this.out.emit('turning', undefined)
        if (half || !turning) this.half = half
      }
      this.out.emit('sponges', this.brushes!.sponges)
      if (this.tricks.charge !== this.charge) this.out.emit('charge', { kind: this.tricks.charging, power: (this.charge = this.tricks.charge) })
    }

    const height = this.detector?.baseline.height ?? (f.points ? snapshot(f.points, f.aspect).height : 1)
    const energy = this.energy.update(f, height)
    this.out.emit('frame', { frame: f, baseline: this.detector?.baseline ?? null, measures: this.detector?.measures ?? null, energy })
  }
}
