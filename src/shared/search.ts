import { store } from './store'
import { esc, fmt } from './ui'

/** Búsqueda en YouTube, la misma en Cantar y Bailar: con clave propia si la hay; si no, por servicios públicos. */
export interface Video { id: string; title: string; by: string; len: number }

const INVIDIOUS = ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de', 'https://yewtu.be', 'https://invidious.f5.si']
const PIPED = ['https://pipedapi.kavin.rocks', 'https://api.piped.private.coffee']

async function json(url: string, params: Record<string, string>): Promise<any> {
  const r = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}
/** La API de Google devuelve los títulos con entidades HTML. */
const decode = (t: string) => { const d = document.createElement('textarea'); d.innerHTML = t; return d.value }
export const isoSeconds = (d = ''): number => {
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0
}

async function viaKey(q: string, key: string, strict: boolean): Promise<Video[]> {
  const api = 'https://www.googleapis.com/youtube/v3/'
  const found = await json(`${api}search`, { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '12', q, key, ...(strict && { safeSearch: 'strict' }) })
  const videos: Video[] = found.items.map((x: any) => ({ id: x.id.videoId, title: decode(x.snippet.title), by: decode(x.snippet.channelTitle), len: 0 }))
  try {
    const d = await json(`${api}videos`, { part: 'contentDetails', id: videos.map((v) => v.id).join(','), key })
    const len = new Map<string, number>(d.items.map((x: any) => [x.id, isoSeconds(x.contentDetails.duration)]))
    for (const v of videos) v.len = len.get(v.id) ?? 0
  } catch { /* sin duración */ }
  return videos
}

/** Pregunta a todos a la vez y se queda con el primero que conteste con resultados. */
function viaFree(q: string): Promise<Video[]> {
  const some = (v: Video[]) => { if (!v.length) throw new Error('vacío'); return v }
  return Promise.any([
    ...INVIDIOUS.map(async (h) => some((await json(`${h}/api/v1/search`, { q, type: 'video' }))
      .filter((x: any) => x.type === 'video').map((x: any) => ({ id: x.videoId, title: x.title, by: x.author, len: x.lengthSeconds })))),
    ...PIPED.map(async (h) => some((await json(`${h}/search`, { q, filter: 'videos' })).items
      .filter((x: any) => x.url?.includes('v=')).map((x: any) => ({ id: x.url.split('v=')[1].slice(0, 11), title: x.title, by: x.uploaderName, len: x.duration })))),
  ])
}

/** null = ningún servicio responde. strict = filtro estricto de YouTube (solo existe con clave). */
export async function searchYouTube(q: string, strict = false): Promise<Video[] | null> {
  const key = store.get('kYtKey')
  if (key) try { return await viaKey(q, key, strict) } catch { /* clave agotada o errónea: probamos sin ella */ }
  try { return await viaFree(q) } catch { return null }
}

export const videoButton = (v: Video): string =>
  `<button type="button" class="v" data-v="${esc(v.id)}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg"><span class="vx"><span class="vt">${esc(v.title)}</span><span class="vm">${esc(v.by || '')}${v.len > 0 ? ` · ${fmt(v.len)}` : ''}</span></span></button>`

export const youTubeLink = (q: string): string =>
  `<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener">YouTube</a>`
