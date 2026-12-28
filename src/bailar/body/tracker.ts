import type { Emitter } from '../../shared/events'
import { BrushTracker } from './brushes'
import { Calibration } from './calibration'
import { DETECTION, type DetectionConfig } from './config'
import { EnergyMeter } from './energy'
import { PoseSmoother, snapshot } from './geometry'
import { MovementDetector } from './movements'
import { Presence } from './presence'
import type { BodyEvents, PoseFrame } from './types'

/** Lógica pura: poses → calibración, presencia, movimientos y energía. Sin cámara ni DOM. */
export class BodyTracker {
  private smoother: PoseSmoother
  private energy: EnergyMeter
  private presence: Presence
  private calibration: Calibration | null = null
  private detector: MovementDetector | null = null
  private brushes: BrushTracker | null = null
  /** Ya avisó de esta vuelta. */
  private half = false

  constructor(private out: Emitter<BodyEvents>, private cfg: DetectionConfig = DETECTION) {
    this.smoother = new PoseSmoother(cfg.smoothing.tauMs)
    this.energy = new EnergyMeter(cfg.energy)
    this.presence = new Presence(cfg.presence)
  }

  startCalibration(): void {
    this.calibration = new Calibration(this.cfg.calibration)
    this.detector = null
    this.brushes = null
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
        this.energy = new EnergyMeter(this.cfg.energy)
        this.presence = new Presence(this.cfg.presence)
        this.presence.visible = true
        this.presence.hint = null
        this.out.emit('calibrated', base)
      }
    } else if (this.detector) {
      const wasVisible = this.presence.visible
      if (this.presence.update(f)) {
        if (wasVisible && !this.presence.visible) { this.detector.lost(); this.brushes?.reset() }
        this.out.emit('presence', { visible: this.presence.visible, hint: this.presence.hint })
      }
      if (this.presence.visible) {
        for (const m of this.detector.update(f)) this.out.emit('movement', m)
        // Girando no se pinta: el cuadro queda como estaba.
        const { turning } = this.detector
        if (turning) this.brushes!.reset()
        else for (const t of this.brushes!.update(f, this.detector.baseline)) this.out.emit('throw', t)
        const half = turning && Math.abs(this.detector.measures?.turned ?? 0) > 180
        if (half && !this.half) this.out.emit('turning', undefined)
        if (half || !turning) this.half = half
      }
    }

    const height = this.detector?.baseline.height ?? (f.points ? snapshot(f.points, f.aspect).height : 1)
    const energy = this.energy.update(f, height)
    this.out.emit('frame', { frame: f, baseline: this.detector?.baseline ?? null, measures: this.detector?.measures ?? null, energy })
  }
}
