import { icon } from './icons'
import { buzz } from './ui'

/** La pone Vite al compilar; la misma va en version.json. */
declare const __APP_VERSION__: string
/** Fecha y hora del push de esta versión. */
declare const __PUSHED_AT__: string

const EVERY_MS = 60_000

/** «29 de diciembre de 2026 a las 19:07», en la hora del dispositivo. */
export const versionDate = () => new Date(__PUSHED_AT__).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' })

/**
 * Avisa cuando se publica una versión nueva. Mira al abrir, cada minuto, al volver a la página y al recuperar la conexión.
 * `free` dice si es buen momento: el aviso nunca sale a mitad de una canción ni encima del video.
 * Devuelve una función para volver a preguntarlo cuando la pantalla cambia.
 */
export function watchVersion(free: () => boolean = () => true): () => void {
  let notice: HTMLElement | null = null
  let checking = false
  let found = false

  const paint = () => {
    if (found && !notice) {
      notice = document.createElement('div')
      notice.id = 'update'
      notice.setAttribute('role', 'status')
      notice.innerHTML = `<span>Hay una nueva versión</span><button>${icon('reset')}Actualizar</button>`
      notice.querySelector('button')!.onclick = (e) => { (e.currentTarget as HTMLButtonElement).disabled = true; buzz(12); void update() }
      document.body.append(notice)
    }
    notice?.classList.toggle('hide', !free())
  }

  const check = async () => {
    if (import.meta.env.DEV || checking || found || document.hidden) return
    checking = true
    try {
      const r = await fetch(new URL(`${import.meta.env.BASE_URL}version.json`, root()), { cache: 'no-store' })
      const { version } = r.ok ? await r.json() : {}
      if (typeof version === 'string' && version !== __APP_VERSION__) { found = true; paint() }
    } catch { /* sin conexión: ya se mirará */ }
    checking = false
  }

  void check()
  setInterval(check, EVERY_MS)
  addEventListener('online', check)
  document.addEventListener('visibilitychange', check)
  return paint
}

/** Raíz de la web: el menú está en ella y los modos, una carpeta más adentro. */
const root = () => new URL(document.getElementById('menu') ? './' : '../', location.href)

/** GitHub Pages deja guardar la página 10 minutos: se pide la nueva antes de recargar. */
async function update(): Promise<void> {
  try { await fetch(location.href, { cache: 'reload' }) } catch { /* se recarga igual */ }
  location.reload()
}
