import type { BadgeId } from '../rules/badges'
import type { ChallengeId } from '../rules/challenges'
import { CHALLENGE_INFO, medal, trickArt, trickInfo, TRICKS } from './catalog'

const $ = (id: string) => document.getElementById(id)!

const BADGE_IDS = TRICKS.map((t) => t.id).filter((id): id is BadgeId => id !== 'spin')
const WON_MS = 1700
const DARE_MS = 3200
const HOW_MS = 5000

/** Retos e insignias en pantalla: el reto y las ganadas a un lado, el aviso arriba y la lista completa. */
export class TricksUi {
  private hideAt = 0
  /** Las que le faltan en este cuadro, y cuántas ideas se le han dado. */
  private left: BadgeId[] = []
  private ideas = 0
  /** Las que ya ganó alguna vez en esta canción: su nombre no se repite en voz alta. */
  private named = new Set<BadgeId>()
  private challenge: ChallengeId = 'all'

  constructor() {
    const panel = $('tricks') as HTMLDialogElement
    panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
    // Fuera de la vista no se dibuja: son varias animaciones.
    panel.addEventListener('close', () => $('trickList').replaceChildren())
    document.querySelectorAll('[data-tricks]').forEach((b) => b.addEventListener('click', () => {
      $('trickList').innerHTML = TRICKS.map((t) => `<li>${trickArt(t)}<b>${t.name}</b><span>${t.how}${t.note ? `<br>${t.note}` : ''}</span></li>`).join('')
        + Object.values(CHALLENGE_INFO).filter((c) => c.id !== 'all').map((c) => `<li>${trickArt(c)}<b>${c.name}</b><span>${c.voice.split('! ')[1]}</span></li>`).join('')
      panel.showModal()
    }))
  }

  /** Lienzo nuevo: quita las insignias del anterior; el reto sigue. rhythm = se oye la música: solo así se puede ganar la de ritmo. */
  fresh(challenge: ChallengeId, first: boolean, rhythm: boolean): void {
    this.challenge = challenge
    this.left = BADGE_IDS.filter((id) => rhythm || id !== 'groove')
    this.ideas = 0
    if (first) this.named.clear()
    $('deck').querySelectorAll('.medal').forEach((m) => m.remove())
    if (first) $('deck').replaceChildren() // con todo el cuerpo: no hay reto que enseñar
    $('deck').className = 'on'
  }

  /** Ganó una y con ella viene otro reto: se celebra arriba y luego se enseña qué parte pinta ahora. El baile no para. Devuelve qué decir. */
  won(id: BadgeId, challenge: ChallengeId): string {
    this.left = this.left.filter((b) => b !== id)
    this.challenge = challenge
    const dare = CHALLENGE_INFO[challenge]
    const deck = $('deck')
    deck.querySelector('div')?.remove()
    deck.insertAdjacentHTML('afterbegin', `<div>${trickArt(dare)}</div>`)
    deck.insertAdjacentHTML('beforeend', medal(id))
    this.show(`${medal(id)}<b>¡${trickInfo(id).name}!</b>`, WON_MS, true, () => this.show(`${trickArt(dare)}<b>¡${dare.name}!</b>`, DARE_MS))
    if (this.named.has(id)) return dare.voice
    this.named.add(id)
    return `¡Insignia ${trickInfo(id).name}! ${dare.voice}`
  }

  /** Se quedó sin ideas: una de pintar y otra de una insignia que le falte, por turnos. Devuelve qué decir. */
  suggest(): string {
    const n = this.ideas++
    if (n % 2 === 0 || !this.left.length) return CHALLENGE_INFO[this.challenge].idea
    const info = trickInfo(this.left[Math.floor(n / 2) % this.left.length])
    this.show(`${trickArt(info)}<b>${info.how}</b>`, HOW_MS)
    return `¡${info.how}, ve!`
  }

  private show(html: string, ms: number, party = false, then = () => this.hide()): void {
    const card = $('trick')
    card.innerHTML = html
    card.className = ''
    void card.offsetWidth // para que vuelva a entrar aunque ya hubiera otra
    card.className = party ? 'on party' : 'on'
    clearTimeout(this.hideAt)
    this.hideAt = window.setTimeout(then, ms)
  }

  hide(): void { clearTimeout(this.hideAt); $('trick').classList.remove('on') }

  /** Se acabó el baile. */
  clear(): void { this.hide(); $('deck').className = '' }
}
