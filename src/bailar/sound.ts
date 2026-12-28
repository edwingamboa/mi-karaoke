/** Voz y efectos cortos. La música siempre es la del reproductor de YouTube. */
type DuckListener = (on: boolean) => void

let voice: SpeechSynthesisVoice | null = null
let duck: DuckListener = () => {}
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null

function pick() {
  const es = synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es')) ?? []
  // Primero una voz latina, que es como están escritas las frases.
  const rank = (v: SpeechSynthesisVoice) => (/CO$/i.test(v.lang) ? 0 : /ES$/i.test(v.lang) ? 2 : 1)
  es.sort((a, b) => rank(a) - rank(b))
  // Mejor una voz del propio dispositivo: no necesita red.
  voice = es.find((v) => v.localService) ?? es[0] ?? null
}
pick()
synth?.addEventListener?.('voiceschanged', pick)

export const onSpeaking = (fn: DuckListener): void => { duck = fn }

/**
 * Dice una frase; la nueva sustituye a la anterior para no acumular retraso.
 * quick = palabra suelta: no baja la música, que si no sube y baja sin parar.
 */
export function say(text: string, quick = false): void {
  if (!synth) return
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang ?? 'es-ES'
  if (voice) u.voice = voice
  u.rate = 0.98
  u.pitch = 1.2
  u.onstart = () => duck(!quick)
  u.onend = u.onerror = () => { if (!synth.speaking) duck(false) }
  synth.speak(u)
}
export const speaking = (): boolean => !!synth?.speaking
export function hush(): void { synth?.cancel(); duck(false) }

let ctx: AudioContext | null = null
/** Hay que llamarlo desde un toque: el navegador no deja sonar antes. */
export function unlock(): void {
  try { ctx ??= new AudioContext(); void ctx.resume() } catch { /* sin efectos */ }
}

function notes(freqs: number[], step: number, volume: number): void {
  if (!ctx || ctx.state !== 'running') return
  freqs.forEach((f, i) => {
    const at = ctx!.currentTime + i * step
    const osc = ctx!.createOscillator()
    const gain = ctx!.createGain()
    osc.type = 'triangle'
    osc.frequency.value = f
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.35)
    osc.connect(gain).connect(ctx!.destination)
    osc.start(at)
    osc.stop(at + 0.4)
  })
}
export const sfx = {
  hit: () => notes([660, 880], 0.07, 0.18),
  star: () => notes([988, 1319], 0.08, 0.14),
  win: () => notes([523, 659, 784, 1047], 0.1, 0.2),
}
