import { icon } from '../../shared/icons'
import { store } from '../../shared/store'
import { toast } from '../../shared/ui'
import { collage, photo, type Extras } from './compose'
import type { Picture } from './store'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** Lo más que Android deja compartir de una vez. */
export const MAX_SHARED = 10

const pad = (n: number) => String(n).padStart(2, '0')
/** «baila-el-lienzo-2026-12-29-1528-2.jpg», con la hora de aquí. */
export function fileName(at: number, n: number | string): string {
  const d = new Date(at)
  return `baila-el-lienzo-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}-${n}.jpg`
}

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

/** Cómo se comparten; se recuerda para la próxima. La pose vale también para la galería: se comparte lo que se ve. */
export interface How extends Extras { together: boolean }
const KEY = 'bShare'
export function lastHow(): How {
  let v: Partial<How> | null = null
  try { v = JSON.parse(store.get(KEY) ?? 'null') as Partial<How> | null } catch { /* como siempre */ }
  return { together: v?.together === true, medals: v?.medals !== false, pose: v?.pose !== false }
}
export const keepHow = (change: Partial<How>): void => store.set(KEY, JSON.stringify({ ...lastHow(), ...change }))

/** Las fotos ya hechas de cada manera: al tocar «Compartir» tienen que estar listas. */
interface Shot { file: File; url: string }
let made: Record<string, Shot[]> = {}
let how: How = { together: false, medals: true, pose: true }
let chosen = new Set<number>()
/** Cambia al abrir y al cerrar: lo que se estaba preparando para antes ya no cuenta. */
let turn = 0

const keyOf = (h: How) => `${h.together ? 'collage' : 'sueltos'}-${h.medals ? 'con' : 'sin'}-${h.pose ? 'pose' : 'dibujo'}`
const current = () => made[keyOf(how)] as Shot[] | undefined
const picked = () => (how.together ? current() : current()?.filter((_, i) => chosen.has(i))) ?? []

/**
 * Sueltos o en un collage, con o sin la pose final y con o sin insignias: se ve tal como va a quedar. Sueltos, se escogen
 * tocándolos. Un solo cuadro sin nada que escoger se comparte ya.
 */
export function openShare(pictures: readonly Picture[], at: number): void {
  if (!pictures.length) return
  const asFile = (b: Blob | ArrayBuffer, n: number | string) => new File([b], fileName(at, n), { type: 'image/jpeg' })
  const plain = pictures.map(({ jpeg }, i) => asFile(jpeg, i + 1))
  const several = pictures.length > 1
  const medals = pictures.some((p) => p.badges.length > 0)
  const pose = pictures.some((p) => p.pose)
  if (!several && !medals && !pose) { void shareFiles(plain); return }
  const panel = $<HTMLDialogElement>('share')
  if (panel.open) return
  clear()
  const mine = turn
  const keep = (h: How, files: File[]) => {
    if (mine !== turn) return
    made[keyOf(h)] = files.map((file) => ({ file, url: URL.createObjectURL(file) }))
    if (keyOf(h) === keyOf(how)) render()
  }
  const last = lastHow()
  how = { together: several && last.together, medals: medals && last.medals, pose: pose && last.pose }
  chosen = new Set(plain.map((_, i) => i).slice(-MAX_SHARED))
  $('shareHow').classList.toggle('hide', !several)
  $('shareMedals').classList.toggle('hide', !medals)
  $('sharePose').classList.toggle('hide', !pose)
  keep({ together: false, medals: false, pose: false }, plain)
  const or = (can: boolean) => (can ? [true, false] : [false])
  const todo = or(several).flatMap((together) => or(medals).flatMap((m) => or(pose).map((p): How => ({ together, medals: m, pose: p })))).filter((h) => !made[keyOf(h)])
  const make = async (h: How) => (h.together ? [asFile(await collage(pictures, h), 'collage')] : Promise.all(pictures.map(async (p, i) => asFile(await photo(p, h), i + 1))))
  void (async () => {
    while (todo.length && mine === turn) {
      // Primero, la que se está viendo.
      const [h] = todo.splice(Math.max(0, todo.findIndex((x) => keyOf(x) === keyOf(how))), 1)
      try { keep(h, await make(h)) } catch (e) {
        console.warn('No se pudo preparar la foto', e)
        keep(h, plain) // mejor los cuadros sueltos que nada
      }
    }
  })()
  render()
  panel.showModal()
}

function render(): void {
  // Mientras se preparan se ven los cuadros solos.
  const shots = current() ?? (how.together ? [] : made[keyOf({ together: false, medals: false, pose: false })])
  const list = $('shareList')
  list.classList.toggle('one', shots.length === 1)
  list.replaceChildren(...shots.map(({ url }, i) => {
    if (shots.length === 1) {
      const img = document.createElement('img')
      img.src = url
      img.alt = how.together ? 'Collage con todos los cuadros' : 'Tu cuadro'
      return img
    }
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
  $('shareWait').classList.toggle('hide', !!current())
  $('shareApart').setAttribute('aria-pressed', String(!how.together))
  $('shareTogether').setAttribute('aria-pressed', String(how.together))
  $('shareMedals').setAttribute('aria-pressed', String(how.medals))
  $('sharePose').setAttribute('aria-pressed', String(how.pose))
  $('shareMax').classList.toggle('hide', shots.length <= MAX_SHARED)
  mark()
}

function mark(): void {
  const n = picked().length
  $('shareList').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(chosen.has(i))))
  const go = $<HTMLButtonElement>('shareGo')
  go.disabled = !n
  go.setAttribute('aria-label', n === 1 ? 'Compartir 1 foto' : `Compartir ${n} fotos`)
  $('shareCount').textContent = n > 1 ? String(n) : ''
}

function choose(change: Partial<How>): void {
  how = { ...how, ...change }
  // Solo se recuerda lo que se tocó: con un cuadro suelto no se ofrece el collage.
  keepHow(change)
  render()
}

function clear(): void {
  turn++
  Object.values(made).flat().forEach((s) => URL.revokeObjectURL(s.url))
  made = {}
  $('shareList').replaceChildren()
}

export function setupShare(): void {
  const panel = $<HTMLDialogElement>('share')
  panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
  panel.addEventListener('close', clear)
  $('shareApart').onclick = () => choose({ together: false })
  $('shareTogether').onclick = () => choose({ together: true })
  $('shareMedals').onclick = () => choose({ medals: !how.medals })
  $('sharePose').onclick = () => choose({ pose: !how.pose })
  $('shareGo').onclick = () => void shareFiles(picked().map((s) => s.file)).then(() => panel.close())
}
