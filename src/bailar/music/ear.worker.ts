/// <reference lib="webworker" />
import { AudioClassifier, FilesetResolver } from '@mediapipe/tasks-audio'
import { lockNetwork } from '../../shared/lockdown'

/* Distingue música de voces, risas, aplausos o ruido (modelo YAMNet). Recibe un segundo de sonido y contesta cuánto de música tiene. */

export type ToEar = { type: 'init'; wasm: string; model: string } | { type: 'sound'; samples: Float32Array; rate: number }
/** ready, o 0–1 para el último sonido. */
export type FromEar = 'ready' | number

const ctx = self as unknown as DedicatedWorkerGlobalScope
const send = (m: FromEar) => ctx.postMessage(m)
lockNetwork(ctx)

let ear: AudioClassifier | null = null

ctx.onmessage = async ({ data }: MessageEvent<ToEar>) => {
  if (data.type === 'init') {
    ear = await AudioClassifier.createFromOptions(await FilesetResolver.forAudioTasks(data.wasm, true), { baseOptions: { modelAssetPath: data.model } })
    send('ready')
    return
  }
  const { samples, rate } = data
  // Volumen igualado: así reconoce también la música bajita.
  let sum = 0
  for (const x of samples) sum += x * x
  const gain = Math.min(30, 0.1 / Math.sqrt(sum / samples.length + 1e-9))
  const heard = ear!.classify(samples.map((x) => x * gain), rate)
  send(Math.max(0, ...heard.map((r) => r.classifications[0]?.categories.find((c) => c.categoryName === 'Music')?.score ?? 0)))
}
