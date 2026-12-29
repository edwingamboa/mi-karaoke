import { store } from './store'

export interface Song { id: string; title: string }

const isSong = (s: unknown): s is Song => {
  const x = s as Song | null
  return !!x && typeof x.title === 'string' && typeof x.id === 'string' && /^[\w-]{11}$/.test(x.id)
}
export const thumb = (id: string): string => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

/** Canciones de YouTube guardadas en este dispositivo, la última primero. Cada modo tiene las suyas. */
export function songShelf(key: string, max = Infinity) {
  const list = (): Song[] => {
    try {
      const v: unknown = JSON.parse(store.get(key) ?? 'null')
      return Array.isArray(v) ? v.filter(isSong).map(({ id, title }) => ({ id, title })) : []
    } catch { return [] }
  }
  const save = (songs: Song[]) => store.set(key, JSON.stringify(songs))
  return {
    list,
    add(song: Song): void { if (isSong(song)) save([song, ...list().filter((s) => s.id !== song.id)].slice(0, max)) },
    remove(id: string): void { save(list().filter((s) => s.id !== id)) },
  }
}

/** Tarjeta para escogerla. */
export function songCard({ id, title }: Song, onPick: () => void): HTMLButtonElement {
  const b = document.createElement('button')
  b.className = 'song'
  const img = document.createElement('img')
  img.src = thumb(id)
  img.alt = ''
  const name = document.createElement('span')
  name.textContent = title
  b.append(img, name)
  b.onclick = onPick
  return b
}
