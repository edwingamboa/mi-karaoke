/** Cinturón de seguridad para los hilos que ven la cámara u oyen el micrófono: solo pueden hablar con nuestra web. */
export function lockNetwork(ctx: DedicatedWorkerGlobalScope): void {
  const nativeFetch = ctx.fetch.bind(ctx)
  ctx.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), ctx.location.href)
    if (url.origin !== ctx.location.origin && url.protocol !== 'blob:' && url.protocol !== 'data:') return Promise.reject(new TypeError('Petición externa bloqueada'))
    return nativeFetch(input, init)
  }
}
