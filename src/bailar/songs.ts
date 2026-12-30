import { songShelf, type Song } from '../shared/songs'
import { store } from '../shared/store'
import { videoId } from '../shared/youtube'
import type { MusicErrorKind } from './music/types'
import { readChanges, type Changes } from './rules/changes'
import { CHARACTER_IDS, type CharacterId } from './visuals/characters'
import { MAX_MINE, PALETTE_IDS, type PaletteId } from './visuals/outfit'
import { STROKE_CHOICES, type StrokeChoice } from './visuals/strokes'

export type { Song }
export interface Settings { palette: PaletteId; character: CharacterId; /** Colores de la paleta propia. */ mine: string[]; stroke: StrokeChoice; /** Qué cambia con cada insignia y con cada lienzo. */ changes: Changes }

const SETTINGS = 'bSettings'

function read<T>(key: string, valid: (v: unknown) => T): T {
  try { return valid(JSON.parse(store.get(key) ?? 'null')) } catch { return valid(null) }
}

const shelf = songShelf('bSongs')
export const listSongs = shelf.list
export const removeSong = shelf.remove
export const loadSettings = (): Settings => read(SETTINGS, (v) => {
  const { palette, character, mine, stroke, changes } = (v ?? {}) as Partial<Settings>
  const colors = Array.isArray(mine) ? [...new Set(mine)].filter((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c)).slice(0, MAX_MINE) : []
  return {
    palette: palette && PALETTE_IDS.includes(palette) && (palette !== 'mine' || colors.length) ? palette : 'random',
    character: character && CHARACTER_IDS.includes(character) ? character : 'panda',
    mine: colors,
    stroke: stroke && STROKE_CHOICES.includes(stroke) ? stroke : 'random',
    changes: readChanges(changes),
  }
})
export const saveSettings = (s: Partial<Settings>): void => store.set(SETTINGS, JSON.stringify({ ...loadSettings(), ...s }))

export class SongError extends Error {
  constructor(readonly kind: MusicErrorKind) { super(kind) }
}

/** Comprueba el enlace con YouTube (oEmbed público, sin clave) y lo guarda. */
export async function addSong(link: string, get: typeof fetch = fetch): Promise<Song> {
  const id = videoId(link)
  if (!id) throw new SongError('invalid')
  let r: Response
  try {
    r = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
  } catch { throw new SongError('offline') }
  if (r.status === 401 || r.status === 403) throw new SongError('notEmbeddable')
  if (r.status === 400 || r.status === 404) throw new SongError('missing')
  if (!r.ok) throw new SongError('unknown')
  const song: Song = { id, title: String(((await r.json()) as { title?: string }).title ?? 'Canción') }
  shelf.add(song)
  return song
}
