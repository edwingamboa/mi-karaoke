import { POSE_KEYS, STAND, type RigPose } from '../figure'

/** Mueve la postura actual hacia la meta, igual de suave a cualquier velocidad de pantalla. */
export function follow(current: RigPose, target: RigPose, dtMs: number, tauMs: number): void {
  const k = 1 - Math.exp(-dtMs / tauMs)
  for (const key of POSE_KEYS) current[key] += (target[key] - current[key]) * k
}

const arms = (l: [number, number, number, number]): Partial<RigPose> => ({
  lux: -l[0], luy: l[1], lfx: -l[2], lfy: l[3], rux: l[0], ruy: l[1], rfx: l[2], rfy: l[3],
})

export type Clip = 'idle' | 'walk' | 'party'

/** Lo que hace el personaje cuando no copia a nadie. */
export const CLIPS: Record<Clip, (t: number) => RigPose> = {
  idle: (t) => ({ ...STAND, rise: -0.012 + 0.012 * Math.sin(t * 2.4), head: 0.06 * Math.sin(t * 1.2) }),
  walk: (t) => {
    const s = Math.sin(t * 7)
    return { ...STAND, lup: Math.max(0, s) * 0.08, rup: Math.max(0, -s) * 0.08, lean: 0.05 * s, luy: 0.8, lfx: 0.3 * s, rfx: 0.3 * s, rise: -0.01 }
  },
  party: (t) => {
    const s = Math.sin(t * 4)
    const up = Math.abs(s)
    return { ...STAND, ...arms([0.65, -0.75, 0.2, -0.95]), lfx: -0.2 + 0.5 * s, rfx: 0.2 + 0.5 * s, x: 0.07 * Math.sin(t * 2), rise: 0.09 * up - 0.03, lup: 0.07 * up, rup: 0.07 * up, lean: 0.1 * s, head: -0.12 * s }
  },
}
