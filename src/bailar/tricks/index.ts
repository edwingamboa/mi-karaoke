import { store } from '../../shared/store'
import { Announcer, type Notice } from './announcer'
import { trickArt, trickInfo, TRICKS, type TrickId } from './catalog'

const KNOWN = 'bTricks'
const $ = (id: string) => document.getElementById(id)!

function known(): Set<TrickId> {
  const ids = (store.get(KNOWN) ?? '').split(' ')
  return new Set(TRICKS.map((t) => t.id).filter((id) => ids.includes(id)))
}

/** Trucos en pantalla: la tarjeta que avisa durante el baile y la lista para consultarlos todos. */
export class TricksUi {
  private announcer = new Announcer(known(), (all) => store.set(KNOWN, all.join(' ')))
  private hideAt = 0
  private ideas = 0

  constructor() {
    const panel = $('tricks') as HTMLDialogElement
    panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
    // Fuera de la vista no se dibuja: son muchas animaciones.
    panel.addEventListener('close', () => $('trickList').replaceChildren())
    document.querySelectorAll('[data-tricks]').forEach((b) => b.addEventListener('click', () => {
      $('trickList').innerHTML = TRICKS.map((t) => `<li>${trickArt(t)}<b>${t.name}</b><span>${t.how}</span></li>`).join('')
      panel.showModal()
    }))
  }

  /** Le salió un truco. Devuelve lo que se anunció, para que la voz lo diga si es la primera vez. */
  happened(id: TrickId, canTalk: boolean): Notice | null {
    const notice = this.announcer.happened(id, performance.now(), canTalk)
    if (notice) this.show(id, notice.ms, false)
    return notice
  }

  /** Se quedó sin ideas: enseña cómo se hace uno. Devuelve qué decir. */
  suggest(): string {
    const id = this.announcer.idea(TRICKS.map((t) => t.id).filter((i) => i !== 'spin'), this.ideas++)
    this.show(id, 5000, true)
    return `¡${trickInfo(id).how}, ve!`
  }

  private show(id: TrickId, ms: number, how: boolean): void {
    const card = $('trick')
    const info = trickInfo(id)
    card.innerHTML = `${trickArt(info)}<b>${how ? info.how : `¡${info.name}!`}</b>`
    card.classList.remove('on')
    void card.offsetWidth // para que vuelva a entrar aunque ya hubiera otra
    card.classList.add('on')
    clearTimeout(this.hideAt)
    this.hideAt = window.setTimeout(() => this.hide(), ms)
  }

  hide(): void { clearTimeout(this.hideAt); $('trick').classList.remove('on') }
}
