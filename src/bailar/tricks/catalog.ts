import type { EffectId } from '../rules/effects'

/** Lo que se enseña: todos los efectos y la vuelta que cambia de cuadro. */
export type TrickId = EffectId | 'spin'

/** Postura del monigote. Ángulos en grados: 0 = abajo, 90 = al lado, 180 = arriba. Brazos: hombro–codo y codo–mano. */
export interface Frame { x?: number; up?: number; crouch?: number; hip?: number; head?: number; lean?: number; l?: [number, number]; r?: [number, number]; legL?: number; legR?: number; turn?: number }

export interface TrickInfo {
  id: TrickId
  name: string
  /** Qué hacer, para leer en la lista y para decirlo en voz alta. */
  how: string
  /** Dibujo del efecto, en un cuadro de 120×100. */
  art: string
  frames: Frame[]
  /** Cuándo se ve el efecto: opacidad en cada postura. */
  show: number[]
  seconds: number
}

const [PINK, CYAN, SUN, GREEN, VIOLET, ORANGE] = ['#ff4fe0', '#00f0ff', '#ffe14d', '#6dff6b', '#a07bff', '#ff8c3a']
const line = (d: string, color: string, w = 5) => `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const dot = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const burst = (x: number, y: number, r: number, a: string, b: string) => Array.from({ length: 8 }, (_, i) => {
  const t = (i * Math.PI) / 4
  const at = (q: number) => `${(x + q * Math.cos(t)).toFixed(1)} ${(y + q * Math.sin(t)).toFixed(1)}`
  return line(`M${at(r * 0.4)}L${at(r)}`, i % 2 ? a : b, 4)
}).join('')

/** Del más especial al más sencillo. Para añadir uno: su movimiento en body, su efecto en rules y aquí cómo se enseña. */
export const TRICKS: TrickInfo[] = [
  {
    id: 'splash', name: 'Salpicón', how: 'Pegá un saltico', seconds: 1.8, show: [0, 0, 0, 1, 1, 1],
    art: line('M42 92Q30 72 14 76', PINK) + line('M46 90Q38 64 28 58', CYAN) + line('M78 92Q90 72 106 76', GREEN) + line('M74 90Q82 64 92 58', SUN) + dot(9, 82, 4, PINK) + dot(24, 50, 4, CYAN) + dot(111, 82, 4, GREEN) + dot(96, 50, 4, SUN),
    frames: [{ crouch: 0.3 }, { up: 16, l: [120, 140], r: [120, 140] }, { up: 16, l: [120, 140], r: [120, 140] }, { crouch: 0.4, l: [70, 90], r: [70, 90] }, {}, {}],
  },
  {
    id: 'burst', name: 'Volcán', how: 'Agachate y subí con toda', seconds: 2.6, show: [0, 0, 0, 1, 1, 1],
    art: line('M56 96Q44 20 18 26', ORANGE) + line('M58 96Q52 12 40 8', PINK) + line('M62 96Q68 12 80 8', CYAN) + line('M64 96Q76 20 102 26', SUN) + dot(12, 34, 4, ORANGE) + dot(34, 14, 4, PINK) + dot(86, 14, 4, CYAN) + dot(108, 34, 4, SUN),
    frames: [{}, { crouch: 1, l: [40, 80], r: [40, 80] }, { crouch: 1, l: [40, 80], r: [40, 80] }, { l: [150, 170], r: [150, 170] }, { l: [150, 170], r: [150, 170] }, {}],
  },
  {
    id: 'wings', name: 'Mariposa', how: 'Cruzá los brazos y abrilos', seconds: 2.6, show: [0, 0, 0, 1, 1, 1],
    art: line('M60 56C30 4 2 14 8 38 12 56 40 58 60 56C32 60 18 72 26 86 36 96 54 78 60 56', PINK, 6) + line('M60 56C90 4 118 14 112 38 108 56 80 58 60 56C88 60 102 72 94 86 84 96 66 78 60 56', PINK, 6) + dot(26, 34, 6, SUN) + dot(94, 34, 6, SUN),
    frames: [{ l: [20, 20] }, { l: [40, -100], r: [40, -100] }, { l: [40, -100], r: [40, -100] }, { l: [100, 110], r: [100, 110] }, { l: [100, 110], r: [100, 110] }, {}],
  },
  {
    id: 'clap', name: 'Fuegos artificiales', how: 'Aplaudí', seconds: 1.8, show: [0, 0, 1, 1, 1, 0],
    art: burst(22, 26, 17, PINK, SUN) + burst(98, 24, 17, CYAN, GREEN) + line('M52 48Q38 40 30 34', PINK, 3) + line('M68 48Q82 40 90 32', CYAN, 3),
    frames: [{ l: [80, 100], r: [80, 100] }, { l: [30, -115], r: [30, -115] }, { l: [30, -115], r: [30, -115] }, { l: [80, 100], r: [80, 100] }, { l: [80, 100], r: [80, 100] }, { l: [80, 100], r: [80, 100] }],
  },
  {
    id: 'statue', name: 'Estatua', how: 'Hacé una pose y no te movás', seconds: 3.4, show: [0, 0, 0, 1, 1, 1],
    art: [[20, 0.62], [100, 0.62]].map(([x, k]) => `<g transform="translate(${x} 92) scale(${k})">${line('M0-30L-13 0M0-30L13 0', CYAN, 9)}${line('M0-54L-20-48-24-32', PINK, 8)}${line('M0-54L14-68 24-84', SUN, 8)}${line('M0-32V-54', VIOLET, 13)}${dot(0, -72, 10, ORANGE)}</g>`).join(''),
    frames: [{}, { l: [70, 15], r: [130, 155], legL: 14, legR: 14 }, { l: [70, 15], r: [130, 155], legL: 14, legR: 14 }, { l: [70, 15], r: [130, 155], legL: 14, legR: 14 }, { l: [70, 15], r: [130, 155], legL: 14, legR: 14 }, {}],
  },
  {
    id: 'tornado', name: 'Tornado', how: 'Hacé círculos con la cabeza', seconds: 1.4, show: [0.9, 1, 0.9, 1, 0.9],
    art: line('M36 6C50 14 72 14 84 6M40 14C52 21 70 21 80 14M46 22C54 27 66 27 74 22', ORANGE),
    frames: [{ head: -7 }, { head: 0 }, { head: 7 }, { head: 0 }, { head: -7 }],
  },
  {
    id: 'top', name: 'Trompo', how: 'Hacé circulitos con la cadera', seconds: 1.2, show: [0.9, 1, 0.9, 1, 0.9],
    art: line('M30 62C44 74 76 74 90 62M36 73C48 83 72 83 84 73M44 84C52 92 68 92 76 84', VIOLET),
    frames: [{ hip: -5 }, { hip: 0 }, { hip: 5 }, { hip: 0 }, { hip: -5 }],
  },
  {
    id: 'spring', name: 'Resorte', how: 'Meneá la cadera bien grande', seconds: 1.6, show: [0.9, 1, 0.9, 1, 0.9],
    art: line('M4 66C14 48 24 50 20 64S8 76 16 62 38 48 34 64 22 76 30 62 46 50 46 64', VIOLET) + line('M116 66C106 48 96 50 100 64S112 76 104 62 82 48 86 64 98 76 90 62 74 50 74 64', VIOLET),
    frames: [{ hip: -13 }, { hip: 0 }, { hip: 13 }, { hip: 0 }, { hip: -13 }],
  },
  {
    id: 'wave', name: 'Olas', how: 'Subí un brazo mientras bajás el otro', seconds: 1.6, show: [0.9, 1, 0.9],
    art: line('M2 28Q14 14 26 28T50 28 74 28 98 28 118 28', CYAN) + line('M2 78Q14 64 26 78T50 78 74 78 98 78 118 78', PINK),
    frames: [{ l: [140, 150], r: [40, 30] }, { l: [40, 30], r: [140, 150] }, { l: [140, 150], r: [40, 30] }],
  },
  {
    id: 'pump', name: 'Montañas', how: 'Subí y bajá los dos brazos', seconds: 1.4, show: [0.9, 1, 0.9],
    art: line('M54 62L38 20 22 66 6 24', CYAN) + line('M66 62L82 20 98 66 114 24', PINK),
    frames: [{ l: [150, 165], r: [150, 165] }, { l: [50, 40], r: [50, 40] }, { l: [150, 165], r: [150, 165] }],
  },
  {
    id: 'armsUp', name: 'Arcoíris', how: 'Los dos brazos bien arriba', seconds: 2.4, show: [0, 1, 1, 0],
    art: line('M6 84A54 74 0 0 1 114 84', PINK) + line('M16 84A44 62 0 0 1 104 84', SUN) + line('M26 84A34 50 0 0 1 94 84', CYAN),
    frames: [{}, { l: [165, 178], r: [165, 178] }, { l: [165, 178], r: [165, 178] }, {}],
  },
  {
    id: 'side', name: 'Viento', how: 'Dá un paso o inclinate a un lado', seconds: 2.4, show: [0, 1, 1, 0],
    art: line('M58 34Q70 22 82 34T116 34', GREEN) + line('M58 66Q70 54 82 66T116 66', CYAN),
    frames: [{}, { x: 12, lean: 9, legR: 16, l: [30, 40], r: [80, 90] }, { x: 12, lean: 9, legR: 16, l: [30, 40], r: [80, 90] }, {}],
  },
  {
    id: 'spin', name: 'Cuadro nuevo', how: 'Dá una vuelta: se guarda tu cuadro y empieza otro', seconds: 2.4, show: [1, 1, 1, 1, 1],
    art: line('M24 90C24 78 96 78 96 90', SUN) + `<path d="M104 88L95 100 87 88Z" fill="${SUN}"/>`,
    frames: [{ turn: 1 }, { turn: 0 }, { turn: -1 }, { turn: 0 }, { turn: 1 }].map((f) => ({ ...f, l: [60, 70], r: [60, 70] })),
  },
]
export const trickInfo = (id: TrickId): TrickInfo => TRICKS.find((t) => t.id === id)!

const rad = Math.PI / 180
/** Monigote que hace el movimiento, con su efecto detrás. Se anima solo (SMIL): no hace falta código por fotograma. */
export function trickArt({ frames, show, seconds, art }: TrickInfo): string {
  const poses = frames.map(({ x = 0, up = 0, crouch = 0, hip = 0, head = 0, lean = 0, l = [16, 10], r = [16, 10], legL = 5, legR = 5, turn = 1 }) => {
    const at = (dx: number, y: number) => ({ x: 60 + x + dx * turn, y: y - up })
    const hipY = 62 + crouch * 17
    const top = hipY - 24
    const arm = (side: number, [a, b]: [number, number]) => {
      const s = { x: side * 6 + lean, y: top + 2 }
      const e = { x: s.x + side * 13 * Math.sin(a * rad), y: s.y + 13 * Math.cos(a * rad) }
      return [s, e, { x: e.x + side * 13 * Math.sin(b * rad), y: e.y + 13 * Math.cos(b * rad) }].map((p) => at(p.x, p.y))
    }
    const leg = (side: number, out: number) => [at(hip + side * 3, hipY), at(hip / 2 + side * (3 + out / 2 + crouch * 13), (hipY + 92) / 2), at(side * (3 + out), 92)]
    return { body: [at(lean, top), at(hip, hipY)], armL: arm(-1, l), armR: arm(1, r), legL: leg(-1, legL), legR: leg(1, legR), head: at(lean * 1.4 + head, top - 12) }
  })
  const n = (v: number) => v.toFixed(1)
  const run = (name: string, values: string[]) => `<animate attributeName="${name}" values="${values.join(';')}" dur="${seconds}s" repeatCount="indefinite"/>`
  const limb = (key: 'body' | 'armL' | 'armR' | 'legL' | 'legR', width: number, color: string) => {
    const d = poses.map((p) => p[key].map((q, i) => `${i ? 'L' : 'M'}${n(q.x)} ${n(q.y)}`).join(''))
    return `<path d="${d[0]}" stroke="${color}" stroke-width="${width}">${run('d', d)}</path>`
  }
  return `<svg viewBox="0 0 120 100" aria-hidden="true"><g opacity="${Math.max(...show)}">${art}${run('opacity', show.map(String))}</g>`
    + `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${limb('legL', 7, '#fff')}${limb('legR', 7, '#fff')}${limb('body', 12, '#fff')}${limb('armL', 6, '#fff')}${limb('armR', 6, '#fff')}</g>`
    + `<circle r="9" fill="#fff" cx="${n(poses[0].head.x)}" cy="${n(poses[0].head.y)}">${run('cx', poses.map((p) => n(p.head.x)))}${run('cy', poses.map((p) => n(p.head.y)))}</circle></svg>`
}
