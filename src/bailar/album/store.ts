import type { BadgeId } from '../rules/badges'

/** Cuántas sesiones se guardan; al llegar otra se va la más vieja. */
export const MAX_SESSIONS = 19
/** pose = el personaje en la pose final, sin fondo (PNG) y del tamaño del cuadro; va aparte para poder quitarla. */
export interface Picture { jpeg: ArrayBuffer; badges: BadgeId[]; pose?: ArrayBuffer }
/** Un baile: cuándo fue y los cuadros que salieron. */
export interface Session { id?: number; at: number; pictures: Picture[] }

const STORE = 'sessions'
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

/** IndexedDB, en este dispositivo: las imágenes no caben en localStorage. */
async function open(): Promise<IDBDatabase> {
  const r = indexedDB.open('bailar', 1)
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
  return done(r)
}

export async function addSession(s: Session): Promise<void> {
  const db = await open()
  try {
    const tx = db.transaction(STORE, 'readwrite')
    const end = new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error) })
    const all = tx.objectStore(STORE)
    all.add(s)
    const keys = all.getAllKeys()
    keys.onsuccess = () => { for (const k of keys.result.slice(0, -MAX_SESSIONS)) all.delete(k) }
    await end
  } finally { db.close() }
}

/** La más nueva primero. */
export async function listSessions(): Promise<Session[]> {
  const db = await open()
  try { return (await done<Session[]>(db.transaction(STORE).objectStore(STORE).getAll())).reverse() } finally { db.close() }
}
