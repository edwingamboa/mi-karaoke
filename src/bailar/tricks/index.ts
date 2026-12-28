import { store } from '../../shared/store'
import { Announcer, FIRST_MS, type Notice } from './announcer'
import { trickArt, trickInfo, TRICKS, type TrickId } from './catalog'

const KNOWN = 'bTricks'
const $ = (id: string) => document.getElementById(id)!

function known(): Set<TrickId> {
  const ids = (store.get(KNOWN) ?? '').split(' ')
  return new Set(TRICKS.map((t) => t.id).filter((id) => ids.includes(id)))
}

/** Lo que se ven grandes, con su nombre, los trucos de un cuadro nuevo. */
const DEAL_MS = 4500
const LIT_MS = 1700
const HIP: readonly TrickId[] = ['top', 'spring']

/** Trucos en pantalla: los tres del cuadro a un lado, la tarjeta de los que salen por primera vez y la lista completa. */
export class TricksUi {
  private announcer = new Announcer(known(), (all) => store.set(KNOWN, all.join(' ')))
  private hideAt = 0
  private ideas = 0
  private dealt: readonly TrickId[] = []
  private shrinkAt = 0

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

  /** Cuadro nuevo: enseña sus trucos en grande y luego los deja pequeños a un lado. */
  deal(ids: readonly TrickId[]): void {
    this.dealt = ids
    const deck = $('deck')
    deck.innerHTML = ids.map((id) => { const t = trickInfo(id); return `<div>${trickArt(t)}<b>${t.name}</b></div>` }).join('')
    deck.className = 'on big'
    clearTimeout(this.shrinkAt)
    this.shrinkAt = window.setTimeout(() => deck.classList.remove('big'), DEAL_MS)
  }

  /** Le salió un truco: su dibujo se enciende y, las primeras veces, sale la tarjeta. Devuelve lo anunciado, para la voz. */
  happened(id: TrickId, canTalk: boolean): Notice | null {
    this.light(id)
    const notice = this.announcer.happened(id, performance.now(), canTalk)
    if (notice?.ms === FIRST_MS) this.show(id, notice.ms, false)
    return notice
  }

  /** Se quedó sin ideas: enseña cómo se hace uno de los de este cuadro. Devuelve qué decir. */
  suggest(): string {
    const id = this.announcer.idea(this.dealt, this.ideas++)
    this.light(id)
    this.show(id, 5000, true)
    return `¡${trickInfo(id).how}, ve!`
  }

  private light(id: TrickId): void {
    const at = this.dealt.findIndex((d) => d === id || (HIP.includes(d) && HIP.includes(id))) // la cadera es un truco con dos dibujos
    const el = $('deck').children[at]
    if (!el) return
    el.classList.add('lit')
    setTimeout(() => el.classList.remove('lit'), LIT_MS)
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

  /** Se acabó el baile. */
  clear(): void { this.hide(); clearTimeout(this.shrinkAt); $('deck').className = '' }
}
