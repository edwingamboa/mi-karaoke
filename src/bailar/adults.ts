import { icon } from '../shared/icons'
import { toast } from '../shared/ui'
import { Body, CameraError } from './body'
import { CAMERA_MESSAGES } from './messages'
import { listSongs, loadSettings, removeSong, ROUND_OPTIONS, saveSettings } from './songs'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const dialog = (id: string) => $<HTMLDialogElement>(id)
export const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

/** Zona para adultos: multiplicación de entrada, quitar canciones, duración y permiso de cámara. */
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
