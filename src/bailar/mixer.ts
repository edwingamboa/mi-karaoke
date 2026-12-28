import { icon } from '../shared/icons'
import { loadSettings, saveSettings } from './songs'
import { say, sfx } from './sound'
import { MAX_MINE, SWATCHES, wheel } from './visuals/outfit'

const $ = (id: string) => document.getElementById(id)!

/** Elegir los colores uno mismo: tocar pone o quita. Va dentro del escenario, sin tapar el reproductor. */
export function setupMixer(onDone: () => void): { open(): void } {
  function render(): void {
    const { mine } = loadSettings()
    $('mixWheel').style.backgroundImage = wheel(mine)
    $('mixWheel').innerHTML = mine.length ? '' : icon('palette')
    ;[...$('swatches').children].forEach((b) => b.setAttribute('aria-pressed', String(mine.includes((b as HTMLElement).dataset.c!))))
  }

  function toggle(color: string): void {
    const { mine } = loadSettings()
    // Con seis puestos, el nuevo entra por el más antiguo: siempre pasa algo al tocar.
    const next = mine.includes(color) ? mine.filter((c) => c !== color) : [...mine, color].slice(-MAX_MINE)
    saveSettings({ mine: next, palette: next.length ? 'mine' : 'random' })
    sfx.star()
    render()
  }

  $('swatches').replaceChildren(...Object.entries(SWATCHES).map(([name, color]) => {
    const b = document.createElement('button')
    b.dataset.c = color
    b.style.backgroundColor = color
    b.setAttribute('aria-label', name)
    b.innerHTML = icon('check')
    b.onclick = () => toggle(color)
    return b
  }))
  $('mixDone').onclick = () => { $('mix').classList.add('hide'); onDone() }

  return { open() { render(); $('mix').classList.remove('hide'); say('¡Escogé tus colores favoritos!') } }
}
