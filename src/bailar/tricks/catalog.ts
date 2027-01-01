import type { BadgeId } from '../rules/badges'
import type { ChallengeId } from '../rules/challenges'

/** Lo que se enseña: las insignias y la vuelta que cambia de cuadro. */
export type TrickId = BadgeId | 'spin'

/** Postura del monigote. Ángulos en grados: 0 = abajo, 90 = al lado, 180 = arriba. Brazos: hombro–codo y codo–mano. */
export interface Frame { x?: number; up?: number; crouch?: number; hip?: number; head?: number; lean?: number; l?: [number, number]; r?: [number, number]; legL?: number; legR?: number; turn?: number }

/** Lo que hace falta para dibujar un monigote. */
export interface Doll {
  /** Dibujo de la insignia, en un cuadro de 120×100. */
  art: string
  frames: Frame[]
  /** Cuándo se ve su dibujo: opacidad en cada postura. */
  show: number[]
  seconds: number
  /** Color de cada parte; sin él, todo blanco. */
  colors?: { arms: string; legs: string; body: string; head: string; hip?: string }
}

export interface TrickInfo extends Doll {
  id: TrickId
  name: string
  /** Qué hacer, para leer en la lista y para decirlo en voz alta. */
  how: string
  /** Cuándo se puede, si no es siempre. */
  note?: string
}

const [PINK, CYAN, SUN, GREEN, VIOLET, ORANGE] = ['#ff4fe0', '#00f0ff', '#ffe14d', '#6dff6b', '#a07bff', '#ff8c3a']
const line = (d: string, color: string, w = 5) => `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const dot = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const burst = (x: number, y: number, r: number, a: string, b: string) => Array.from({ length: 8 }, (_, i) => {
  const t = (i * Math.PI) / 4
  const at = (q: number) => `${(x + q * Math.cos(t)).toFixed(1)} ${(y + q * Math.sin(t)).toFixed(1)}`
  return line(`M${at(r * 0.4)}L${at(r)}`, i % 2 ? a : b, 4)
}).join('')

/** Para añadir una insignia: su movimiento en body/tricks.ts, su nombre en rules/badges.ts y aquí cómo se enseña. */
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
    id: 'statue', name: 'Estatua', how: 'Los dos brazos arriba y no te movás', seconds: 3.4, show: [0, 0, 0, 1, 1, 1],
    art: [[20, 0.62], [100, 0.62]].map(([x, k]) => `<g transform="translate(${x} 92) scale(${k})">${line('M0-30L-13 0M0-30L13 0', CYAN, 9)}${line('M0-54L-16-62-24-80', PINK, 8)}${line('M0-54L14-68 24-84', SUN, 8)}${line('M0-32V-54', VIOLET, 13)}${dot(0, -72, 10, ORANGE)}</g>`).join(''),
    frames: [{}, { l: [110, 150], r: [130, 155], legL: 14, legR: 14 }, { l: [110, 150], r: [130, 155], legL: 14, legR: 14 }, { l: [110, 150], r: [130, 155], legL: 14, legR: 14 }, { l: [110, 150], r: [130, 155], legL: 14, legR: 14 }, {}],
  },
  {
    id: 'groove', name: 'Al ritmo', how: 'Bailá siguiendo la música', note: 'Con «Tu música»', seconds: 1.2, show: [1, 0.35, 1, 0.35, 1],
    art: line('M16 58V22L36 16V52', CYAN) + dot(11, 59, 6, CYAN) + dot(31, 53, 6, CYAN) + line('M92 56V20', PINK) + line('M92 20Q104 24 106 36', PINK) + dot(87, 57, 6, PINK) + line('M34 98H86', SUN, 4),
    frames: [{ hip: -9, l: [120, 150], r: [40, 100] }, { crouch: 0.25, l: [80, 120], r: [80, 120] }, { hip: 9, l: [40, 100], r: [120, 150] }, { crouch: 0.25, l: [80, 120], r: [80, 120] }, { hip: -9, l: [120, 150], r: [40, 100] }],
  },
  {
    id: 'spin', name: 'Lienzo nuevo', how: 'Dá una vuelta: se guarda tu cuadro y empieza otro', seconds: 2.4, show: [1, 1, 1, 1, 1],
    art: line('M24 90C24 78 96 78 96 90', SUN) + `<path d="M104 88L95 100 87 88Z" fill="${SUN}"/>`,
    frames: [{ turn: 1 }, { turn: 0 }, { turn: -1 }, { turn: 0 }, { turn: 1 }].map((f) => ({ ...f, l: [60, 70], r: [60, 70] })),
  },
]
export const trickInfo = (id: TrickId): TrickInfo => TRICKS.find((t) => t.id === id)!

/** La pose final: prueba varias y se queda en una. */
export const FINAL_POSE: Doll = {
  seconds: 4, show: [0, 0, 0, 1, 1, 1],
  art: line('M14 20H4V34M106 20H116V34M14 96H4V82M106 96H116V82', SUN, 4) + dot(24, 40, 3, PINK) + dot(97, 34, 3, CYAN),
  frames: [{ l: [60, 150], r: [30, -60], hip: 6 }, { l: [100, 100], r: [100, 100], legL: 14, legR: 14 }, { l: [40, -60], r: [150, 170], hip: -7, legR: 16 }, { l: [40, -60], r: [150, 170], hip: -7, legR: 16 }, { l: [40, -60], r: [150, 170], hip: -7, legR: 16 }, { l: [60, 150], r: [30, -60], hip: 6 }],
  colors: { arms: PINK, legs: CYAN, body: '#fff', head: SUN },
}

const OFF = '#5b5b6e'
const LIT = [0.9, 1, 0.9]
export interface ChallengeInfo extends Doll { id: ChallengeId; name: string; /** Para leer en la lista. */ how: string; /** Idea para seguir pintando. */ idea: string }
/** Retos: qué partes pintan en un cuadro. Las apagadas van en gris, también en el personaje. */
export const CHALLENGE_INFO: Record<ChallengeId, ChallengeInfo> = {
  all: {
    id: 'all', name: 'Todo el cuerpo', how: 'Pinta todo tu cuerpo.', idea: '¡Empinate y movete a los lados!', seconds: 1.8, show: LIT, art: '',
    frames: [{ l: [140, 150], r: [60, 50], legL: 12, hip: -4 }, { l: [100, 100], r: [100, 100], hip: 4 }, { l: [60, 50], r: [140, 150], legR: 12, hip: -4 }, { l: [100, 100], r: [100, 100], hip: 4 }, { l: [140, 150], r: [60, 50], legL: 12, hip: -4 }],
    colors: { arms: PINK, legs: CYAN, body: '#fff', head: SUN, hip: VIOLET },
  },
  hands: {
    id: 'hands', name: 'Reto manos', how: 'Solo pintan tus manos.', idea: '¡Empinate y movete a los lados!', seconds: 1.4, show: LIT, art: '',
    frames: [{ l: [150, 160], r: [60, 50] }, { l: [60, 50], r: [150, 160] }, { l: [150, 160], r: [60, 50] }],
    colors: { arms: PINK, legs: OFF, body: OFF, head: OFF },
  },
  feet: {
    id: 'feet', name: 'Reto pies', how: 'Solo pintan tus pies.', idea: '¡Pasos grandes y paticas!', seconds: 1.4, show: LIT, art: '',
    frames: [{ legL: 26, lean: 3 }, { legL: 5 }, { legR: 26, lean: -3 }, { legL: 5 }, { legL: 26, lean: 3 }],
    colors: { arms: OFF, legs: CYAN, body: OFF, head: OFF },
  },
  hipHands: {
    id: 'hipHands', name: 'Caderita y manos', how: 'Meneá la cadera y pintá con las manos.', idea: '¡Caderita y brazos!', seconds: 1.4, show: LIT, art: '',
    frames: [{ hip: -11, l: [150, 160], r: [60, 50] }, { hip: 11, l: [60, 50], r: [150, 160] }, { hip: -11, l: [150, 160], r: [60, 50] }],
    colors: { arms: PINK, legs: OFF, body: OFF, head: OFF, hip: VIOLET },
  },
  hipFeet: {
    id: 'hipFeet', name: 'Caderita y pies', how: 'Meneá la cadera y pintá con los pies.', idea: '¡Caderita y pasos grandes!', seconds: 1.6, show: LIT, art: '',
    frames: [{ hip: -11, legL: 26 }, { hip: 0, legL: 5 }, { hip: 11, legR: 26 }, { hip: 0, legL: 5 }, { hip: -11, legL: 26 }],
    colors: { arms: OFF, legs: CYAN, body: OFF, head: OFF, hip: VIOLET },
  },
}

/** Los que no ocupan todo su cuadro se centran aparte. */
const PLACE: Partial<Record<BadgeId, string>> = { clap: 'translate(16 37) scale(.73)', splash: 'translate(19 10) scale(.68)' }
/** La insignia: su dibujo dentro de una medalla dorada. */
export const medal = (id: BadgeId): string => `<svg class="medal" viewBox="0 0 120 120" role="img" aria-label="Insignia ${trickInfo(id).name}"><circle cx="60" cy="60" r="58" fill="#b8860b"/><circle cx="60" cy="60" r="54" fill="${SUN}"/><circle cx="60" cy="60" r="45" fill="#15102b"/><g transform="${PLACE[id] ?? 'translate(22 28) scale(.63)'}">${trickInfo(id).art}</g></svg>`

const rad = Math.PI / 180
/** Monigote que hace el movimiento, con el dibujo de la insignia detrás. Se anima solo (SMIL): no hace falta código por fotograma. */
export function trickArt({ frames, show, seconds, art, colors = { arms: '#fff', legs: '#fff', body: '#fff', head: '#fff' } }: Doll): string {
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
  const ball = (r: number, color: string, at: (p: (typeof poses)[number]) => { x: number; y: number }) => {
    const all = poses.map(at)
    return `<circle r="${r}" fill="${color}" cx="${n(all[0].x)}" cy="${n(all[0].y)}">${run('cx', all.map((q) => n(q.x)))}${run('cy', all.map((q) => n(q.y)))}</circle>`
  }
  return `<svg viewBox="0 0 120 100" aria-hidden="true"><g opacity="${Math.max(...show)}">${art}${run('opacity', show.map(String))}</g>`
    + `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${limb('legL', 7, colors.legs)}${limb('legR', 7, colors.legs)}${limb('body', 12, colors.body)}${limb('armL', 6, colors.arms)}${limb('armR', 6, colors.arms)}</g>`
    + (colors.hip ? ball(9, colors.hip, (p) => p.body[1]) : '')
    + `${ball(9, colors.head, (p) => p.head)}</svg>`
}
