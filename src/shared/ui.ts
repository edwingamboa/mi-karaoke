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
