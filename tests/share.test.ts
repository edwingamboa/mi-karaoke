import { afterEach, describe, expect, it, vi } from 'vitest'
import { fileName, shareFiles } from '../src/bailar/album/share'

vi.mock('../src/shared/icons', () => ({ icon: () => '' }))
const photos = [1, 2].map((n) => new File([new Uint8Array(4)], fileName(new Date(2026, 11, 9, 7, 5).getTime(), n), { type: 'image/jpeg' }))
afterEach(() => vi.unstubAllGlobals())
/** Un navegador de mentira. Devuelve lo compartido y lo descargado. */
const browser = (nav: object) => {
  const saved: string[] = []
  vi.useFakeTimers()
  vi.stubGlobal('navigator', nav)
  vi.stubGlobal('document', { getElementById: () => ({ classList: { add() {}, remove() {}, toggle() {} } }), createElement: () => { const a = { download: '', href: '', click: () => saved.push(a.download) }; return a } })
  return saved
}
const failing = (name: string) => ({ canShare: () => true, share: () => Promise.reject(Object.assign(new Error('x'), { name })) })

describe('compartir', () => {
  it('cada foto lleva la fecha y su número', () => expect(photos.map((p) => p.name)).toEqual(['baila-el-lienzo-2026-12-09-0705-1.jpg', 'baila-el-lienzo-2026-12-09-0705-2.jpg']))
  it('abre el menú del dispositivo solo con las fotos, sin textos ni enlaces', async () => {
    const share = vi.fn(() => Promise.resolve())
    const saved = browser({ canShare: () => true, share })
    await shareFiles(photos)
    expect(share.mock.calls).toEqual([[{ files: photos }]])
    expect(saved).toEqual([])
  })
  it('cerrar el menú sin compartir no hace nada', async () => { const saved = browser(failing('AbortError')); await shareFiles(photos); vi.runAllTimers(); expect(saved).toEqual([]) })
  it.each([['no sabe compartir', {}], ['falla', failing('NotAllowedError')]])('si el navegador %s, las descarga', async (_n, nav) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const saved = browser(nav); await shareFiles(photos); vi.runAllTimers()
    expect(saved).toEqual(photos.map((p) => p.name))
  })
})
