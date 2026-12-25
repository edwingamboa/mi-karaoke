/** Emisor de eventos tipado: es la única vía por la que se comunican los módulos. */
export class Emitter<M extends object> {
  private subs = new Map<keyof M, Set<(p: never) => void>>()

  on<K extends keyof M>(type: K, fn: (payload: M[K]) => void): () => void {
    let set = this.subs.get(type)
    if (!set) this.subs.set(type, (set = new Set()))
    set.add(fn as (p: never) => void)
    return () => void set.delete(fn as (p: never) => void)
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    for (const fn of [...(this.subs.get(type) ?? [])]) (fn as (p: M[K]) => void)(payload)
  }
}
