import { icon } from '../shared/icons'
import { buzz, toast } from '../shared/ui'
import { videoId } from '../shared/youtube'
import { Body, CameraError } from './body'
import { CAMERA_MESSAGES, MUSIC_MESSAGES } from './messages'
import { addSong, listSongs, loadSettings, removeSong, ROUND_OPTIONS, saveSettings, SongError } from './songs'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const dialog = (id: string) => $<HTMLDialogElement>(id)
export const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

/** Zona para adultos: multiplicación de entrada, canciones, duración y permiso de cámara. */
export function setupAdults(body: Body, onChange: () => void): { open: () => void } {
  let answer = 0

  const open = () => {
    const a = 6 + Math.floor(Math.random() * 4)
    const b = 6 + Math.floor(Math.random() * 4)
    answer = a * b
    $('gateQ').textContent = `Para entrar: ¿cuánto es ${a} × ${b}?`
    $<HTMLInputElement>('gateIn').value = ''
    dialog('gate').showModal()
    $('gateIn').focus()
  }

  $('gateForm').onsubmit = (e) => {
    e.preventDefault()
    if (Number($<HTMLInputElement>('gateIn').value) !== answer) {
      $('gateMsg').textContent = 'Ese no es el resultado. Prueba otra vez.'
      $<HTMLInputElement>('gateIn').select()
      return
    }
    dialog('gate').close()
    render()
    dialog('settings').showModal()
  }

  for (const d of [dialog('gate'), dialog('settings')]) {
    d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('[data-close]')) d.close() })
  }

  const message = (id: string, text: string, kind: '' | 'good' | 'bad') => {
    $(id).textContent = text
    $(id).className = `hint ${kind}`
  }

  function render() {
    const list = $('mine')
    list.replaceChildren(...listSongs().map((s) => {
      const li = document.createElement('li')
      const img = document.createElement('img')
      img.src = thumb(s.id)
      img.alt = ''
      const name = document.createElement('span')
      name.textContent = s.title
      const del = document.createElement('button')
      del.className = 'round ghost'
      del.setAttribute('aria-label', `Quitar ${s.title}`)
      del.innerHTML = icon('trash')
      del.onclick = () => { removeSong(s.id); render(); onChange(); toast(`Quitada: ${s.title}`) }
      li.append(img, name, del)
      return li
    }))
    const { roundSeconds } = loadSettings()
    $('secs').replaceChildren(...ROUND_OPTIONS.map((n) => {
      const b = document.createElement('button')
      b.textContent = n === 60 ? '1 min' : n === 90 ? '1 min y medio' : '2 min'
      b.setAttribute('aria-pressed', String(n === roundSeconds))
      b.onclick = () => { saveSettings({ roundSeconds: n }); render() }
      return b
    }))
  }

  $('addForm').onsubmit = async (e) => {
    e.preventDefault()
    const input = $<HTMLInputElement>('link')
    const btn = $<HTMLButtonElement>('addBtn')
    btn.disabled = true
    message('addMsg', 'Comprobando…', '')
    try {
      const song = await addSong(input.value)
      input.value = ''
      buzz(15)
      toast('Canción añadida')
      message('addMsg', `Añadida: «${song.title}».`, 'good')
      render()
      onChange()
    } catch (err) {
      message('addMsg', MUSIC_MESSAGES[err instanceof SongError ? err.kind : 'unknown'], 'bad')
    }
    btn.disabled = false
  }

  // Como en Cantar: pegar un enlace válido basta, sin otro toque.
  const link = $<HTMLInputElement>('link')
  link.addEventListener('paste', () => setTimeout(() => { if (videoId(link.value)) $<HTMLFormElement>('addForm').requestSubmit() }, 60))
  $('pasteBtn').onclick = async () => {
    try { link.value = await navigator.clipboard.readText(); $<HTMLFormElement>('addForm').requestSubmit() } catch { link.focus(); toast('Mantén pulsado el campo y elige Pegar') }
  }

  $('tryCam').onclick = async () => {
    message('camMsg', 'Preparando… la primera vez tarda un poco.', '')
    try {
      await body.start()
      message('camMsg', 'Todo listo: la cámara y la detección funcionan.', 'good')
    } catch (e) {
      message('camMsg', CAMERA_MESSAGES[e instanceof CameraError ? e.kind : 'busy'], 'bad')
    }
    body.stop()
  }

  return { open }
}
