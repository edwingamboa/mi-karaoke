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
  private challenge: ChallengeId = 'all'

  constructor() {
    const panel = $('tricks') as HTMLDialogElement
    panel.addEventListener('click', (e) => { if (e.target === panel || (e.target as Element).closest('[data-close]')) panel.close() })
    // Fuera de la vista no se dibuja: son varias animaciones.
    panel.addEventListener('close', () => $('trickList').replaceChildren())
    document.querySelectorAll('[data-tricks]').forEach((b) => b.addEventListener('click', () => {
      $('trickList').innerHTML = TRICKS.map((t) => `<li>${trickArt(t)}<b>${t.name}</b><span>${t.how}${t.note ? `<br>${t.note}` : ''}</span></li>`).join('')
        + Object.values(CHALLENGE_INFO).filter((c) => c.id !== 'all').map((c) => `<li>${trickArt(c)}<b>${c.name}</b><span>${c.how}</span></li>`).join('')
      panel.showModal()
    }))
  }

  /** Lienzo nuevo: quita las insignias del anterior. dare = trae otro reto. rhythm = se oye la música: solo así se puede ganar la de ritmo. */
  fresh(challenge: ChallengeId, first: boolean, dare: boolean, rhythm: boolean): void {
    this.challenge = challenge
    this.left = BADGE_IDS.filter((id) => rhythm || id !== 'groove')
    this.ideas = 0
    $('deck').className = 'on'
    if (first) { $('deck').replaceChildren(); return } // con todo el cuerpo: no hay reto que enseñar
    $('deck').querySelectorAll('.medal').forEach((m) => m.remove())
    if (dare) this.dare()
  }

  /** Ganó una: se celebra arriba y, si trae otro reto, luego se enseña. El baile no para. */
  won(id: BadgeId, challenge: ChallengeId, dare: boolean): void {
    this.left = this.left.filter((b) => b !== id)
    this.challenge = challenge
    if (dare) this.pinDare()
    $('deck').insertAdjacentHTML('beforeend', medal(id))
    this.show(`${medal(id)}<b>¡${trickInfo(id).name}!</b>`, dare ? WON_MS : WON_MS * 1.5, true, dare ? () => this.dare() : undefined)
  }

  /** Enseña el reto de ahora: qué partes pintan. */
  private dare(): void {
    this.pinDare()
    const info = CHALLENGE_INFO[this.challenge]
    this.show(`${trickArt(info)}<b>¡${info.name}!</b>`, DARE_MS)
  }

  /** El reto, a la vista a un lado. */
  private pinDare(): void {
    $('deck').querySelector('div')?.remove()
    $('deck').insertAdjacentHTML('afterbegin', `<div>${trickArt(CHALLENGE_INFO[this.challenge])}</div>`)
  }

  /** Se quedó sin ideas: una de pintar y otra de una insignia que le falte, por turnos. */
  suggest(): void {
    const n = this.ideas++
    if (n % 2 === 0 || !this.left.length) { this.idea(); return }
    const info = trickInfo(this.left[Math.floor(n / 2) % this.left.length])
    this.hint(`${trickArt(info)}<b>${info.how}</b>`)
  }

  /** Cómo seguir pintando con lo que pinta ahora. */
  idea(): void {
    const dare = CHALLENGE_INFO[this.challenge]
    this.hint(`${trickArt(dare)}<b>${dare.idea}</b>`)
  }

  /** El lienzo está lleno: una vuelta trae otro. */
  inviteTurn(): void { this.hint(`${trickArt(trickInfo('spin'))}<b>¡Date una vueltica!</b>`) }

  /** Una idea nunca tapa la celebración de una insignia ni su reto. */
  private hint(html: string): void { if (!$('trick').classList.contains('on')) this.show(html, HOW_MS) }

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
