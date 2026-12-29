import { icon } from '../shared/icons'
import { loadSettings, saveSettings } from './songs'
import { say, sfx } from './sound'
import { MAX_MINE, wheelColor } from './visuals/outfit'

const $ = (id: string) => document.getElementById(id)!
/** Puntos por lado de la rueda; el navegador la suaviza al ampliarla. */
const SIZE = 180

/** Paleta propia: una rueda con todos los colores y seis botes, uno por parte del cuerpo. Se guarda al soltar. */
export function setupMixer(onDone: () => void): { open(): void } {
  const wheel = $('mixWheel') as HTMLCanvasElement
  const dot = $('mixDot')
  const tone = $('mixTone') as HTMLInputElement
  let mine: string[] = []
  /** Bote que se está llenando. */
  let slot = 0
  const at = { hue: 0, sat: 0.9 }
  const color = () => wheelColor(at.hue, at.sat, +tone.value / 100)

  function paintWheel(): void {
    const g = wheel.getContext('2d')!
    const img = g.createImageData(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const [dx, dy] = [(x + 0.5) / SIZE * 2 - 1, (y + 0.5) / SIZE * 2 - 1]
      const c = parseInt(wheelColor((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(dx, dy)), +tone.value / 100).slice(1), 16)
      img.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * SIZE + x) * 4)
    }
    g.putImageData(img, 0, 0)
  }
  function paintDot(): void {
    const a = at.hue * Math.PI / 180
    dot.style.left = `${50 + 50 * at.sat * Math.cos(a)}%`
    dot.style.top = `${50 + 50 * at.sat * Math.sin(a)}%`
    dot.style.background = color()
  }
  function paintSlots(preview?: string): void {
    ;[...$('mixSlots').children].forEach((el, i) => {
      const b = el as HTMLElement
      const c = i === slot && preview ? preview : mine[i]
      b.style.background = c ?? ''
      b.classList.toggle('full', !!c)
      b.setAttribute('aria-pressed', String(i === slot))
      b.setAttribute('aria-label', c ? (i === slot ? `Quitar color ${i + 1}` : `Cambiar color ${i + 1}`) : `Color ${i + 1}, vacío`)
      b.innerHTML = !c ? icon('plus') : i === slot && !preview ? icon('x') : ''
      ;(b as HTMLButtonElement).disabled = i > mine.length // se llenan en orden
    })
  }
  function save(next: string[]): void {
    mine = [...new Set(next)]
    saveSettings({ mine, palette: mine.length ? 'mine' : 'random' })
  }
  /** Suelta el color en su bote y pasa al siguiente vacío; llenos todos, se queda en el mismo. */
  function drop(): void {
    const next = [...mine]
    next[slot] = color()
    save(next)
    slot = Math.min(mine.length, MAX_MINE - 1)
    sfx.star()
    paintSlots()
  }

  function aim(e: PointerEvent): void {
    const r = wheel.getBoundingClientRect()
    const [dx, dy] = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]
    at.hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360
    at.sat = Math.min(1, Math.hypot(dx, dy))
    paintDot()
    paintSlots(color())
  }
  let finger: number | null = null
  wheel.width = wheel.height = SIZE
  wheel.onpointerdown = (e) => { if (finger !== null) return; finger = e.pointerId; try { wheel.setPointerCapture(finger) } catch { /* ya soltó */ } aim(e) }
  wheel.onpointermove = (e) => { if (e.pointerId === finger) aim(e) }
  wheel.onpointerup = (e) => { if (e.pointerId === finger) { finger = null; drop() } }
  wheel.onpointercancel = (e) => { if (e.pointerId === finger) { finger = null; paintSlots() } }
  wheel.onkeydown = (e) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]
    if (step) { at.hue = (at.hue + step[0] + 360) % 360; at.sat = Math.max(0, Math.min(1, at.sat + step[1])); paintDot(); paintSlots(color()) } else if (e.key === 'Enter' || e.key === ' ') drop()
    else return
    e.preventDefault()
  }
  tone.oninput = () => { paintWheel(); paintDot() }

  $('mixSlots').replaceChildren(...Array.from({ length: MAX_MINE }, (_, i) => {
    const b = document.createElement('button')
    b.onclick = () => {
      if (i === slot && mine[i]) { save(mine.filter((_, k) => k !== i)); slot = Math.min(mine.length, MAX_MINE - 1) } else slot = i
      paintSlots()
    }
    return b
  }))
  $('mixDone').onclick = () => { $('mix').classList.add('hide'); onDone() }

  return {
    open() {
      mine = loadSettings().mine
      slot = Math.min(mine.length, MAX_MINE - 1)
      paintWheel(); paintDot(); paintSlots()
      $('mix').classList.remove('hide')
      say('¡Escogé tus colores favoritos! Tocá la rueda.')
    },
  }
}
