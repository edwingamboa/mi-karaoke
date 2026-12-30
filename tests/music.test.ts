import { beforeEach, describe, expect, it } from 'vitest'
import { videoId } from '../src/shared/youtube'
import { MusicClock } from '../src/bailar/music/clock'
import { DEFAULT_CHANGES, readChanges } from '../src/bailar/rules/changes'
import { addSong, listSongs, loadSettings, removeSong, saveSettings } from '../src/bailar/songs'

const ID = 'M7lc1UVf-VE'

describe('enlaces', () => {
  it.each([
    ID, `https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?app=desktop&v=${ID}&t=3`, `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`, `Mira esto: https://youtu.be/${ID}`, `youtube.com/watch?v=${ID}`, `https://music.youtube.com/watch?v=${ID}&list=x`,
  ])('acepta %s', (u) => expect(videoId(u)).toBe(ID))
  it.each(['', 'hola', `https://malo.com/watch?v=${ID}`, `https://noyoutube.com/watch?v=${ID}`, 'https://youtube.com/watch?v=corto', 'https://www.youtube.com/@canal'])(
    'rechaza %s', (u) => expect(videoId(u)).toBeNull())
})

describe('reloj de la canción', () => {
  it('un anuncio (estado "sonando" pero el tiempo no corre) es espera', () => {
    const c = new MusicClock()
    expect(c.update(0, 5, 0)).toBe('idle')
    for (let t = 200; t < 5000; t += 200) expect(c.update(t, 1, 0)).toBe('waiting')
    c.update(5000, 1, 0.2)
    expect(c.update(5200, 1, 0.4)).toBe('playing')
  })
  it('detecta cortes, pausas y el final', () => {
    const c = new MusicClock()
    let s = 0
    for (let t = 0; t <= 2000; t += 200) c.update(t, 1, (s += 0.2))
    expect(c.state).toBe('playing')
    expect(c.update(2200, 2, s)).toBe('waiting')
    expect(c.update(2400, 1, s + 0.2)).toBe('playing')
    expect(c.update(3600, 1, s + 0.2)).toBe('waiting')
    expect(c.update(3800, 0, s + 0.2)).toBe('ended')
  })
})

describe('canciones', () => {
  const data = new Map<string, string>()
  beforeEach(() => {
    data.clear()
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) } })
  })
  const reply = (status: number, body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch

  it('guarda, no duplica y borra', async () => {
    await addSong(ID, reply(200, { title: 'Uno' }))
    await addSong(`https://youtu.be/${ID}`, reply(200, { title: 'Dos' }))
    expect(listSongs()).toEqual([{ id: ID, title: 'Dos' }])
    removeSong(ID)
    expect(listSongs()).toEqual([])
  })
  it('distingue los errores y no guarda nada', async () => {
    await expect(addSong('hola', reply(200))).rejects.toMatchObject({ kind: 'invalid' })
    await expect(addSong(ID, reply(401))).rejects.toMatchObject({ kind: 'notEmbeddable' })
    await expect(addSong(ID, reply(404))).rejects.toMatchObject({ kind: 'missing' })
    await expect(addSong(ID, (async () => { throw new TypeError() }) as typeof fetch)).rejects.toMatchObject({ kind: 'offline' })
    expect(listSongs()).toEqual([])
  })
  it('la paleta propia se guarda, se limpia y no queda elegida vacía', () => {
    saveSettings({ palette: 'mine', mine: ['#ff4b4b', '#3d6bff'] })
    saveSettings({ character: 'rana' })
    expect(loadSettings()).toEqual({ palette: 'mine', character: 'rana', mine: ['#ff4b4b', '#3d6bff'], stroke: 'random', changes: DEFAULT_CHANGES })
    data.set('bSettings', '{"palette":"mine","mine":["#ff4b4b","#ff4b4b","url(x)",3]}')
    expect(loadSettings().mine).toEqual(['#ff4b4b'])
    data.set('bSettings', '{"palette":"mine","mine":"nada"}')
    expect(loadSettings().palette).toBe('random')
  })
  it('aguanta datos corruptos', () => {
    data.set('bSongs', '{mal')
    data.set('bSettings', '{"roundSeconds":90,"palette":"rara"}')
    expect(listSongs()).toEqual([])
    expect(loadSettings()).toEqual({ palette: 'random', character: 'panda', mine: [], stroke: 'random', changes: DEFAULT_CHANGES })
  })
})

it('lo que cambia con insignias y lienzos: se respeta lo guardado y lo que falte o esté mal vuelve a lo de siempre', () => {
  expect(readChanges({ badge: { colors: false, challenge: 'sí' } })).toEqual({ badge: { colors: false, challenge: false }, canvas: DEFAULT_CHANGES.canvas })
  for (const bad of [null, 3, 'x', { badge: null }]) expect(readChanges(bad)).toEqual(DEFAULT_CHANGES)
})
