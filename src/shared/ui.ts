/** Respuesta al toque, igual en todos los modos. */
export const buzz = (ms: number): void => { try { navigator.vibrate?.(ms) } catch { /* sin vibración */ } }

let timer: ReturnType<typeof setTimeout> | undefined
/** Aviso corto abajo. Necesita <div id="toast" role="status"></div> en la página. */
export function toast(text: string): void {
  const el = document.getElementById('toast')
  if (!el) return
  el.textContent = text
  el.classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => el.classList.remove('show'), 2600)
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Texto ajeno dentro de HTML. */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c])
/** Segundos → m:ss */
export const fmt = (s: number): string => { const n = Math.round(s || 0); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` }
