import type { BadgeId } from '../rules/badges'
import type { ChallengeId } from '../rules/challenges'
import { CHALLENGE_INFO, medal, trickArt, trickInfo, TRICKS } from './catalog'

const $ = (id: string) => document.getElementById(id)!

/** Lo que se ve grande, con su nombre, la insignia de un cuadro nuevo. */
const DEAL_MS = 4500
const WON_MS = 2600
const DARE_MS = 3200
const HOW_MS = 5000

/** Retos e insignias en pantalla: los de este cuadro a un lado, el aviso arriba y la lista completa. */
export class TricksUi {
  private hideAt = 0
  private shrinkAt = 0
  private goal: BadgeId | null = null
  private challenge: ChallengeId = 'all'

  constructor() {
    const panel = $('tricks') as HTMLDialogElement
    panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
    // Fuera de la vista no se dibuja: son varias animaciones.
    panel.addEventListener('close', () => $('trickList').replaceChildren())
    document.querySelectorAll('[data-tricks]').forEach((b) => b.addEventListener('click', () => {
      $('trickList').innerHTML = TRICKS.map((t) => `<li>${trickArt(t)}<b>${t.name}</b><span>${t.how}</span></li>`).join('')
        + Object.values(CHALLENGE_INFO).filter((c) => c.id !== 'all').map((c) => `<li>${trickArt(c)}<b>${c.name}</b><span>${c.voice.split('! ')[1]}</span></li>`).join('')
      panel.showModal()
    }))
  }

  /** Cuadro nuevo: enseña su reto y su insignia en grande y luego los deja pequeños a un lado. El primero no se anuncia. Devuelve qué decir. */
  deal(id: BadgeId, challenge: ChallengeId, announce: boolean): string {
    this.goal = id
    this.challenge = challenge
    const dare = CHALLENGE_INFO[challenge]
    const deck = $('deck')
    deck.innerHTML = `${announce ? `<div>${trickArt(dare)}<b>${dare.name}</b></div>` : ''}<div class="goal">${trickArt(trickInfo(id))}<b>${trickInfo(id).name}</b></div>`
    deck.className = 'on big'
    clearTimeout(this.shrinkAt)
    this.shrinkAt = window.setTimeout(() => deck.classList.remove('big'), DEAL_MS)
    if (announce) this.show(`${trickArt(dare)}<b>¡${dare.name}!</b>`, DARE_MS)
    return dare.voice
  }

  /** La ganó: se quita de un lado y se celebra arriba. El baile no para. */
  won(id: BadgeId): void {
    this.goal = null
    clearTimeout(this.shrinkAt)
    $('deck').className = 'on won'
    this.show(`${medal(id)}<b>¡${trickInfo(id).name}!</b>`, WON_MS, true)
  }

  /** Se quedó sin ideas: enseña cómo se gana la de este cuadro. Devuelve qué decir. */
  suggest(): string {
    if (!this.goal) return CHALLENGE_INFO[this.challenge].idea
    const info = trickInfo(this.goal)
    this.show(`${trickArt(info)}<b>${info.how}</b>`, HOW_MS)
    return `¡${info.how}, ve!`
  }

  private show(html: string, ms: number, party = false): void {
    const card = $('trick')
    card.innerHTML = html
    card.className = ''
    void card.offsetWidth // para que vuelva a entrar aunque ya hubiera otra
    card.className = party ? 'on party' : 'on'
    clearTimeout(this.hideAt)
    this.hideAt = window.setTimeout(() => this.hide(), ms)
  }

  hide(): void { clearTimeout(this.hideAt); $('trick').classList.remove('on') }

  /** Se acabó el baile. */
  clear(): void { this.hide(); clearTimeout(this.shrinkAt); $('deck').className = '' }
}
