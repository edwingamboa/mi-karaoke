import { store } from '../shared/store'
import { videoId } from '../shared/youtube'
import type { MusicErrorKind } from './music/types'
import { CHARACTER_IDS, type CharacterId } from './visuals/characters'
import { MAX_MINE, PALETTE_IDS, SWATCHES, type PaletteId } from './visuals/outfit'
import { STROKE_CHOICES, type StrokeChoice } from './visuals/strokes'

export interface Song { id: string; title: string }
export interface Settings { palette: PaletteId; character: CharacterId; /** Colores de la paleta propia. */ mine: string[]; stroke: StrokeChoice }

const SONGS = 'bSongs'
const SETTINGS = 'bSettings'

function read<T>(key: string, valid: (v: unknown) => T): T {
  try { return valid(JSON.parse(store.get(key) ?? 'null')) } catch { return valid(null) }
}

const isSong = (s: unknown): s is Song => {
  const x = s as Song | null
  return !!x && typeof x.title === 'string' && typeof x.id === 'string' && /^[\w-]{11}$/.test(x.id)
}

export const listSongs = (): Song[] => read(SONGS, (v) => (Array.isArray(v) ? v.filter(isSong).map(({ id, title }) => ({ id, title })) : []))
export const removeSong = (id: string): void => store.set(SONGS, JSON.stringify(listSongs().filter((s) => s.id !== id)))
export const loadSettings = (): Settings => read(SETTINGS, (v) => {
  const { palette, character, mine, stroke } = (v ?? {}) as Partial<Settings>
  const known: string[] = Object.values(SWATCHES)
  const colors = Array.isArray(mine) ? [...new Set(mine)].filter((c) => known.includes(c)).slice(0, MAX_MINE) : []
  return {
    palette: palette && PALETTE_IDS.includes(palette) && (palette !== 'mine' || colors.length) ? palette : 'random',
    character: character && CHARACTER_IDS.includes(character) ? character : 'panda',
    mine: colors,
    stroke: stroke && STROKE_CHOICES.includes(stroke) ? stroke : 'random',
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
  store.set(SONGS, JSON.stringify([song, ...listSongs().filter((s) => s.id !== id)]))
  return song
}
