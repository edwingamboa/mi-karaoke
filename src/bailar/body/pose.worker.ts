/// <reference lib="webworker" />
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

/* La detección corre aquí para que un fotograma lento no frene el juego. */

export type ToWorker = { type: 'init'; wasm: string; model: string; cpu: boolean } | { type: 'frame'; bitmap: ImageBitmap; t: number }
export type FromWorker =
  | { type: 'ready'; delegate: string }
  | { type: 'failed'; message: string }
  | { type: 'pose'; t: number; ms: number; aspect: number; data: Float32Array | null; turn?: number }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const send = (m: FromWorker, transfer: Transferable[] = []) => ctx.postMessage(m, transfer)

// Cinturón de seguridad: este hilo ve la cámara, así que solo puede hablar con nuestra web.
const nativeFetch = ctx.fetch.bind(ctx)
ctx.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), ctx.location.href)
  if (url.origin !== ctx.location.origin && url.protocol !== 'blob:' && url.protocol !== 'data:') return Promise.reject(new TypeError('Petición externa bloqueada'))
  return nativeFetch(input, init)
}

let landmarker: PoseLandmarker | null = null

async function init(wasm: string, model: string, cpu: boolean) {
  const files = await FilesetResolver.forVisionTasks(wasm, true)
  let error: unknown
  for (const delegate of cpu ? (['CPU'] as const) : (['GPU', 'CPU'] as const)) {
    try {
      landmarker = await PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: model, delegate },
        canvas: new OffscreenCanvas(1, 1),
        runningMode: 'VIDEO',
        numPoses: 1,
      })
      send({ type: 'ready', delegate })
      return
    } catch (e) { error = e }
  }
  throw error
}

ctx.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'init') {
    try { await init(data.wasm, data.model, data.cpu) } catch (e) { send({ type: 'failed', message: String(e) }) }
    return
  }
  const { bitmap, t } = data
  const start = performance.now()
  const aspect = bitmap.width / bitmap.height
  let out: Float32Array | null = null
  let turn: number | undefined
  try {
    const found = landmarker?.detectForVideo(bitmap, t)
    const pose = found?.landmarks[0]
    if (pose) {
      out = new Float32Array(pose.length * 3)
      pose.forEach((p, i) => out!.set([p.x, p.y, p.visibility ?? 0], i * 3))
      // Orientación del tronco, con las medidas en 3D: hombros (11, 12) y caderas (23, 24).
      const w = found!.worldLandmarks[0]
      if (w) turn = Math.atan2(w[11].z - w[12].z + w[23].z - w[24].z, w[11].x - w[12].x + w[23].x - w[24].x)
    }
  } finally {
    bitmap.close()
    send({ type: 'pose', t, ms: performance.now() - start, aspect, data: out, turn }, out ? [out.buffer] : [])
  }
}
