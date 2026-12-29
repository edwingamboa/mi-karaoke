import { icon } from '../../shared/icons'
import { toast } from '../../shared/ui'
import type { Picture } from './store'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** Lo más que Android deja compartir de una vez. */
export const MAX_SHARED = 10

const pad = (n: number) => String(n).padStart(2, '0')
/** «baila-el-lienzo-2026-12-29-1528-2.jpg», con la hora de aquí. */
export function fileName(at: number, n: number): string {
  const d = new Date(at)
  return `baila-el-lienzo-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}-${n}.jpg`
}

export type Sharable = Pick<Picture, 'jpeg'>

function download(files: File[]): void {
  files.forEach((f, i) => setTimeout(() => { // de una en una: seguidas, algunos navegadores solo guardan la primera
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f)
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 20000)
  }, i * 350))
  toast(files.length > 1 ? 'Fotos guardadas en el dispositivo' : 'Foto guardada en el dispositivo')
}

/**
 * Abre el menú de compartir del dispositivo. La web no envía nada: lo hace la app que se elija. Tiene que llamarse
 * directamente al tocar, con las fotos ya listas. Si el navegador no sabe compartir fotos, las descarga.
 */
export async function shareFiles(files: File[]): Promise<void> {
  if (!files.length) return
  if (!navigator.canShare?.({ files })) { download(files); return }
  try { await navigator.share({ files }) } catch (e) {
    const { name } = e as Error
    if (name === 'AbortError' || name === 'InvalidStateError') return // lo cerró, o ya estaba abierto
    console.warn('No se pudo compartir', e)
    download(files)
  }
}

let files: File[] = []
let chosen = new Set<number>()
let urls: string[] = []

/** Una foto se comparte sin preguntar; con varias, se escogen tocándolas (empiezan todas marcadas). */
export function openShare(pictures: readonly Sharable[], at: number): void {
  const all = pictures.map(({ jpeg }, i) => new File([jpeg], fileName(at, i + 1), { type: 'image/jpeg' }))
  if (all.length < 2) { void shareFiles(all); return }
  const panel = $<HTMLDialogElement>('share')
  if (panel.open) return
  files = all
  chosen = new Set(files.map((_, i) => i).slice(-MAX_SHARED))
  urls = files.map((f) => URL.createObjectURL(f))
  $('shareList').replaceChildren(...urls.map((url, i) => {
    const b = document.createElement('button')
    b.setAttribute('aria-label', `Cuadro ${i + 1}`)
    b.innerHTML = `<img src="${url}" alt="">${icon('check')}`
    b.onclick = () => {
      if (chosen.has(i)) chosen.delete(i)
      else if (chosen.size < MAX_SHARED) chosen.add(i)
      mark()
    }
    return b
  }))
  $('shareMax').classList.toggle('hide', files.length <= MAX_SHARED)
  mark()
  panel.showModal()
}

function mark(): void {
  ;[...$('shareList').children].forEach((b, i) => b.setAttribute('aria-pressed', String(chosen.has(i))))
  const go = $<HTMLButtonElement>('shareGo')
  go.disabled = !chosen.size
  go.setAttribute('aria-label', chosen.size === 1 ? 'Compartir 1 cuadro' : `Compartir ${chosen.size} cuadros`)
  $('shareCount').textContent = chosen.size ? String(chosen.size) : ''
}

export function setupShare(): void {
  const panel = $<HTMLDialogElement>('share')
  panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
  panel.addEventListener('close', () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; files = []; $('shareList').replaceChildren() })
  $('shareGo').onclick = () => void shareFiles(files.filter((_, i) => chosen.has(i))).then(() => panel.close())
}
