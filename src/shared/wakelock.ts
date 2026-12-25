/** Mantiene la pantalla encendida mientras se juega. */
let lock: WakeLockSentinel | null = null

export async function keepAwake(): Promise<void> {
  if (lock || !('wakeLock' in navigator)) return
  try {
    lock = await navigator.wakeLock.request('screen')
    lock.addEventListener('release', () => { lock = null })
  } catch { /* batería baja o pestaña oculta */ }
}
