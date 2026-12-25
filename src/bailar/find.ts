import { searchYouTube, videoButton, youTubeLink } from '../shared/search'
import { toast } from '../shared/ui'
import { videoId } from '../shared/youtube'
import { MUSIC_MESSAGES } from './messages'
import { addSong, SongError, type Song } from './songs'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

/** Buscar o pegar una canción. Al elegirla se guarda en la lista y se empieza, como en Cantar. */
export function setupFind(onPick: (s: Song) => void): void {
  const dialog = $<HTMLDialogElement>('find')
  const input = $<HTMLInputElement>('q')
  /** Descarta respuestas de una búsqueda anterior o de un panel ya cerrado. */
  let turn = 0

  const say = (html: string, bad = false) => { $('findMsg').innerHTML = html; $('findMsg').classList.toggle('bad', bad) }

  function open() {
    input.value = ''
    $('ytRes').replaceChildren()
    say('')
    dialog.showModal()
    input.focus()
  }
  for (const b of document.querySelectorAll<HTMLElement>('[data-find]')) b.onclick = open
  dialog.addEventListener('close', () => { turn++ })
  dialog.addEventListener('click', (e) => { if (e.target === dialog || (e.target as Element).closest('[data-close]')) dialog.close() })

  async function pick(link: string) {
    const mine = ++turn
    say('Preparando la canción…')
    try {
      const song = await addSong(link)
      if (mine !== turn) return
      dialog.close()
      onPick(song)
    } catch (e) {
      if (mine === turn) say(MUSIC_MESSAGES[e instanceof SongError ? e.kind : 'unknown'], true)
    }
  }

  async function search(q: string) {
    const mine = ++turn
    input.blur()
    $('ytRes').replaceChildren()
    say('Buscando en YouTube…')
    const videos = await searchYouTube(q, true)
    if (mine !== turn) return
    if (!videos?.length) { say(`${videos ? 'Sin resultados.' : 'La búsqueda no responde ahora mismo.'} Abre ${youTubeLink(q)}, copia el enlace y pégalo aquí.`); return }
    say('')
    $('ytRes').innerHTML = videos.slice(0, 12).map(videoButton).join('')
  }

  const run = () => {
    const text = input.value.trim()
    if (!text) input.focus()
    else if (videoId(text)) void pick(text)
    else if (/^https?:/i.test(text)) say(MUSIC_MESSAGES.invalid, true)
    else void search(text)
  }

  $('findForm').onsubmit = (e) => { e.preventDefault(); run() }
  input.addEventListener('paste', () => setTimeout(() => { if (videoId(input.value)) run() }, 60))
  $('pasteBtn').onclick = async () => {
    try { input.value = await navigator.clipboard.readText(); run() } catch { input.focus(); toast('Mantén pulsado el campo y elige Pegar') }
  }
  $('ytRes').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button[data-v]')
    if (b) void pick(b.dataset.v!)
  }
}
