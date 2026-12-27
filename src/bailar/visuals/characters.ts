import type { BottomId, HeadwearId } from './wardrobe'

interface Character {
  /** Cómo lo dice la voz al elegirlo. */
  name: string
  /** Color de mangas y piernas, hasta donde empieza la prenda de color. */
  sleeve: number
  leg: number
  headwear: HeadwearId
  bottom: BottomId
}

/**
 * Personajes. Comparten cuerpo y articulaciones (rig.ts); cada uno tiene su cara, su ropa y su carácter.
 * Para añadir otro: carpeta en art/ con head, head-happy, torso y tail (mismas medidas) y una línea aquí.
 */
export const CHARACTERS = {
  panda: { name: 'El panda aventurero', sleeve: 0x2f7bff, leg: 0xff6a3d, headwear: 'cap', bottom: 'shorts' },
  oso: { name: 'El oso rebelde', sleeve: 0x34344a, leg: 0x34344a, headwear: 'mohawk', bottom: 'shorts' },
  jaguar: { name: 'El jaguar futbolista', sleeve: 0xe8324a, leg: 0xffb52e, headwear: 'headband', bottom: 'shorts' },
  coneja: { name: 'La coneja dulce', sleeve: 0xffb3d6, leg: 0xf7efff, headwear: 'bow', bottom: 'tutu' },
  rana: { name: 'La rana chistosa', sleeve: 0xffd23f, leg: 0x5fd04a, headwear: 'propeller', bottom: 'shorts' },
  gata: { name: 'La gata misteriosa', sleeve: 0x20202c, leg: 0x55527a, headwear: 'ribbons', bottom: 'skirt' },
} satisfies Record<string, Character>
export type CharacterId = keyof typeof CHARACTERS
export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[]

export type Part = 'head' | 'head-happy' | 'torso' | 'tail'
export const PARTS: Part[] = ['head', 'head-happy', 'torso', 'tail']
const files = import.meta.glob<string>('./art/*/*.svg', { eager: true, query: '?url', import: 'default' })
export const artUrl = (id: CharacterId, part: Part): string => files[`./art/${id}/${part}.svg`]
