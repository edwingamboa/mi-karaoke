import { icon } from '../../shared/icons'
import type { BadgeId } from '../rules/badges'
import { BADGES } from '../rules/badges'
import { medal } from '../tricks/catalog'
import { openShare, setupShare } from './share'
import { addSession, listSessions, type Picture } from './store'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** «Martes, 29 de diciembre, 3:28 p. m.»; el año, solo si no es este. */
const dateOf = (at: number) => {
  const year = new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  const s = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year, hour: 'numeric', minute: '2-digit' }).format(at)
  return (s[0].toUpperCase() + s.slice(1)).replace(/(\d)\s([ap])\.\s?m\./, '$1\u00a0$2.\u00a0m.')
}

/** Los cuadros como fotos. */
async function toPictures(collages: readonly { shot: HTMLCanvasElement; badges: readonly BadgeId[] }[]): Promise<Picture[]> {
  const pictures: Picture[] = []
  for (const { shot, badges } of collages) {
    const blob = await new Promise<Blob | null>((ok) => shot.toBlob(ok, 'image/jpeg', 0.92))
    if (blob) pictures.push({ jpeg: await blob.arrayBuffer(), badges: [...badges] })
  }
  return pictures
}

/** Guarda los cuadros de un baile y los devuelve. Si no se puede guardar (sin espacio, modo privado), el juego sigue igual. */
export async function keepSession(collages: Parameters<typeof toPictures>[0], at = Date.now()): Promise<Picture[]> {
  const pictures = await toPictures(collages).catch(() => [])
  if (!pictures.length) return []
  try {
    await addSession({ at, pictures })
    void navigator.storage?.persist?.().catch(() => {}) // que el navegador no la borre para hacer sitio
  } catch (e) { console.warn('No se pudo guardar en la galería', e) }
  return pictures
}

/** La galería: los bailes, del más nuevo al más viejo, con su fecha. Tocar un cuadro lo abre en grande. */
export function setupAlbum(): void {
  const panel = $<HTMLDialogElement>('album')
  const big = $<HTMLDialogElement>('art')
  let urls: string[] = []
  let shown: { url: string; at: number; badges: BadgeId[]; jpeg: ArrayBuffer }[] = []
  let current = 0

  const free = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; shown = []; $('albumList').replaceChildren(); $<HTMLImageElement>('artImg').removeAttribute('src') }
  const medals = (badges: readonly BadgeId[]) => badges.filter((b) => BADGES.includes(b)).map(medal).join('')

  function view(i: number): void {
    current = (i + shown.length) % shown.length
    const { url, at, badges } = shown[current]
    const img = $<HTMLImageElement>('artImg')
    img.src = url
    img.alt = `Cuadro del ${dateOf(at)}`
    $('artDate').textContent = dateOf(at)
    $('artMedals').innerHTML = medals(badges)
    if (!big.open) big.showModal()
  }

  async function open(): Promise<void> {
    if (panel.open) return
    free()
    panel.showModal()
    const sessions = await listSessions().catch(() => [])
    if (!panel.open || urls.length) return // la cerró mientras cargaba
    $('albumEmpty').classList.toggle('hide', sessions.length > 0)
    $('albumList').replaceChildren(...sessions.map(({ at, pictures }) => {
      const li = document.createElement('li')
      const h = document.createElement('h3')
      const time = document.createElement('time')
      time.dateTime = new Date(at).toISOString()
      time.textContent = dateOf(at)
      h.append(time)
      const wall = document.createElement('div')
      wall.append(...pictures.map(({ jpeg, badges }) => {
        const url = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }))
        urls.push(url)
        const n = shown.push({ url, at, badges, jpeg }) - 1
        const b = document.createElement('button')
        b.setAttribute('aria-label', 'Ver el cuadro en grande')
        const img = document.createElement('img')
        img.src = url
        img.alt = ''
        b.append(img)
        b.insertAdjacentHTML('beforeend', badges.length ? `<p>${medals(badges)}</p>` : '')
        b.onclick = () => view(n)
        return b
      }))
      const share = document.createElement('button')
      share.className = 'round share'
      share.setAttribute('aria-label', `Compartir los cuadros del ${dateOf(at)}`)
      share.innerHTML = icon('share')
      share.onclick = () => openShare(pictures, at)
      const head = document.createElement('header')
      head.append(h, share)
      li.append(head, wall)
      return li
    }))
  }

  setupShare()
  $('artShare').onclick = () => { const { jpeg, badges, at } = shown[current]; openShare([{ jpeg, badges }], at) }
  $('artPrev').innerHTML = icon('left')
  $('artNext').innerHTML = icon('right')
  $('artPrev').onclick = () => view(current - 1)
  $('artNext').onclick = () => view(current + 1)
  big.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') view(current - 1); if (e.key === 'ArrowRight') view(current + 1) })
  for (const d of [panel, big]) d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('[data-close]')) d.close() })
  panel.addEventListener('close', free)
  $('openAlbum').onclick = () => void open()
}

export { openShare }
