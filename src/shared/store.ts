/** localStorage que nunca lanza (modo privado, cuota llena…). */
export const store = {
  get(k: string): string | null { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string | number): void { try { localStorage.setItem(k, String(v)) } catch { /* sin espacio */ } },
  del(k: string): void { try { localStorage.removeItem(k) } catch { /* nada */ } },
}
