import { icon } from '../../shared/icons'
import type { BadgeId } from '../rules/badges'
import { BADGES } from '../rules/badges'
import { medal } from '../tricks/catalog'
import type { Collage } from '../visuals'
import { photo } from './compose'
import { keepHow, lastHow, openShare, setupShare } from './share'
import { addSession, listSessions, type Picture } from './store'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** «Martes, 29 de diciembre, 3:28 p. m.»; el año, solo si no es este. */
const dateOf = (at: number) => {
  const year = new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  const s = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year, hour: 'numeric', minute: '2-digit' }).format(at)
  return (s[0].toUpperCase() + s.slice(1)).replace(/(\d)\s([ap])\.\s?m\./, '$1\u00a0$2.\u00a0m.')
}

type Art = Pick<Collage, 'shot' | 'badges' | 'pose'>
const bytes = async (c: HTMLCanvasElement, type: string) => (await new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.92)))?.arrayBuffer()

/** Los cuadros como fotos. */
async function toPictures(collages: readonly Art[]): Promise<Picture[]> {
  const pictures: Picture[] = []
  for (const { shot, badges, pose } of collages) {
    const jpeg = await bytes(shot, 'image/jpeg')
    const front = pose && (await bytes(pose, 'image/png'))
    if (jpeg) pictures.push({ jpeg, badges: [...badges], ...(front && { pose: front }) })
  }
  return pictures
}

/** El cuadro con la pose final delante, para verlo. El dibujo no se toca. */
export function posed({ shot, pose }: Art): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = shot.width
  c.height = shot.height
  const g = c.getContext('2d')!
  g.drawImage(shot, 0, 0)
  if (pose) g.drawImage(pose, 0, 0)
  return c
}

/** Guarda los cuadros de un baile y los devuelve. Si no se puede guardar (sin espacio, modo privado), el juego sigue igual. */
export async function keepSession(collages: readonly Art[], at = Date.now()): Promise<Picture[]> {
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
  /** whole = con la pose delante; se hace al abrirlo. */
  let shown: { url: string; at: number; picture: Picture; whole?: string }[] = []
  let current = 0

  const free = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; shown = []; $('albumList').replaceChildren(); $<HTMLImageElement>('artImg').removeAttribute('src') }
  const medals = (badges: readonly BadgeId[]) => badges.filter((b) => BADGES.includes(b)).map(medal).join('')

  /** La pose se ve o no en toda la galería, y se comparte igual. */
  function paintPose(): void {
    const { pose } = lastHow()
    panel.classList.toggle('noPose', !pose)
    for (const id of ['albumPose', 'artPose']) $(id).setAttribute('aria-pressed', String(pose))
  }
  function togglePose(): void {
    keepHow({ pose: !lastHow().pose })
    paintPose()
    if (big.open) void view(current)
  }

  async function view(i: number): Promise<void> {
    current = (i + shown.length) % shown.length
    const now = shown[current]
    const { url, at, picture } = now
    const withPose = !!picture.pose && lastHow().pose
    if (withPose && !now.whole) {
      const whole = await photo(picture, { medals: false, pose: true }).then(URL.createObjectURL).catch(() => url)
      if (shown[current] !== now) { if (whole !== url) URL.revokeObjectURL(whole); return } // ya pasó a otro o cerró
      if (whole !== url) urls.push(whole)
      now.whole = whole
      if (!lastHow().pose) return
    }
    const img = $<HTMLImageElement>('artImg')
    img.src = withPose ? now.whole! : url
    img.alt = `Cuadro del ${dateOf(at)}`
    $('artDate').textContent = dateOf(at)
    $('artMedals').innerHTML = medals(picture.badges)
    $('artPose').classList.toggle('hide', !picture.pose)
    if (!big.open) big.showModal()
  }

  async function open(): Promise<void> {
    if (panel.open) return
    free()
    paintPose()
    $('albumPose').classList.add('hide')
    panel.showModal()
    const sessions = await listSessions().catch(() => [])
    if (!panel.open || urls.length) return // la cerró mientras cargaba
    $('albumPose').classList.toggle('hide', !sessions.some((s) => s.pictures.some((p) => p.pose)))
    $('albumEmpty').classList.toggle('hide', sessions.length > 0)
    $('albumList').replaceChildren(...sessions.map(({ at, pictures }) => {
      const li = document.createElement('li')
      const h = document.createElement('h3')
      const time = document.createElement('time')
      time.dateTime = new Date(at).toISOString()
      time.textContent = dateOf(at)
      h.append(time)
      const wall = document.createElement('div')
      wall.append(...pictures.map((picture) => {
        const { jpeg, badges, pose } = picture
        const link = (data: ArrayBuffer, type: string) => { const url = URL.createObjectURL(new Blob([data], { type })); urls.push(url); return url }
        const url = link(jpeg, 'image/jpeg')
        const n = shown.push({ url, at, picture }) - 1
        const b = document.createElement('button')
        b.setAttribute('aria-label', 'Ver el cuadro en grande')
        const img = document.createElement('img')
        img.src = url
        img.alt = ''
        b.append(img)
        if (pose) b.insertAdjacentHTML('beforeend', `<img class="pose" alt="" src="${link(pose, 'image/png')}">`)
        b.insertAdjacentHTML('beforeend', badges.length ? `<p>${medals(badges)}</p>` : '')
        b.onclick = () => void view(n)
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
  $('artShare').onclick = () => { const { picture, at } = shown[current]; openShare([picture], at) }
  $('artPose').innerHTML = icon('dance')
  $('artPose').onclick = $('albumPose').onclick = togglePose
  $('share').addEventListener('close', () => { if (panel.open) { paintPose(); if (big.open) void view(current) } })
  $('artPrev').innerHTML = icon('left')
  $('artNext').innerHTML = icon('right')
  $('artPrev').onclick = () => void view(current - 1)
  $('artNext').onclick = () => void view(current + 1)
  big.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') void view(current - 1); if (e.key === 'ArrowRight') void view(current + 1) })
  for (const d of [panel, big]) d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('[data-close]')) d.close() })
  panel.addEventListener('close', free)
  $('openAlbum').onclick = () => void open()
}

export { openShare }
