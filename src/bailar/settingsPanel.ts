import { icon } from '../shared/icons'
import { thumb } from '../shared/songs'
import { toast } from '../shared/ui'
import { Body, CameraError } from './body'
import { CAMERA_MESSAGES } from './messages'
import type { Change, Moment } from './rules/changes'
import { listSongs, loadSettings, removeSong, saveSettings } from './songs'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const dialog = (id: string) => $<HTMLDialogElement>(id)

/** Ajustes: qué cambia al bailar, quitar canciones y permiso de cámara. */
export function setupSettings(body: Body, onChange: () => void): { open: () => void } {
  const panel = dialog('settings')
  const open = () => { render(); panel.showModal() }
  panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })

  const message = (id: string, text: string, kind: '' | 'good' | 'bad') => {
    $(id).textContent = text
    $(id).className = `hint ${kind}`
  }

  const switches = [...document.querySelectorAll<HTMLElement>('[data-change]')].map((b) => {
    const [moment, key] = b.dataset.change!.split('.') as [Moment, keyof Change]
    const paint = () => b.setAttribute('aria-checked', String(loadSettings().changes[moment][key]))
    b.setAttribute('aria-label', `${b.textContent!.trim()}, ${moment === 'badge' ? 'al ganar una insignia' : 'al dar la vuelta'}`)
    b.onclick = () => {
      const { changes } = loadSettings()
      changes[moment][key] = !changes[moment][key]
      saveSettings({ changes })
      paint()
    }
    return paint
  })

  function render() {
    switches.forEach((paint) => paint())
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
