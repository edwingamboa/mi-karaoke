import { beforeEach, describe, expect, it, vi } from 'vitest'
import { songShelf } from '../src/shared/songs'

const id = (n: number) => `cancion-${String(n).padStart(3, '0')}`
describe('últimas canciones', () => {
  const data = new Map<string, string>()
  beforeEach(() => { data.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) }) })
  it('la última va primero, sin repetirse, y las más viejas se van', () => {
    const s = songShelf('x', 3)
    for (const n of [1, 2, 3, 1, 4]) s.add({ id: id(n), title: `C${n}` })
    expect(s.list().map((x) => x.title)).toEqual(['C4', 'C1', 'C3'])
    s.remove(id(1))
    expect(s.list().map((x) => x.title)).toEqual(['C4', 'C3'])
  })
  it('cada modo guarda las suyas, y lo que no es una canción no entra ni rompe', () => {
    songShelf('a').add({ id: id(1), title: 'A' })
    songShelf('a').add({ id: 'mala', title: 'B' })
    expect(songShelf('a').list()).toHaveLength(1)
    expect(songShelf('b').list()).toEqual([])
    data.set('b', '{roto'); expect(songShelf('b').list()).toEqual([])
  })
})
