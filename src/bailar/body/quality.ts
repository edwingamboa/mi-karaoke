import type { DetectionConfig } from './config'

/** Avisa de que hay que bajar la resolución si los fps se quedan cortos un rato seguido. */
export class QualityGovernor {
  private lowSince: number | null = null
  private waitUntil = 0
  constructor(private cfg: DetectionConfig['quality']) {}

  shouldReduce(t: number, detectionFps: number, renderFps: number): boolean {
    const low = detectionFps < this.cfg.minDetectionFps || renderFps < this.cfg.minRenderFps
    if (!low || t < this.waitUntil) { this.lowSince = null; return false }
    this.lowSince ??= t
    if (t - this.lowSince < this.cfg.sustainMs) return false
    this.lowSince = null
    this.waitUntil = t + this.cfg.cooldownMs
    return true
  }
}
