import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

/* MediaPipe se sirve desde la propia web (nada de CDN): copiamos su wasm a public/. */
const destino = resolve(import.meta.dirname, 'public/mediapipe')
mkdirSync(destino, { recursive: true })
for (const kind of ['vision', 'audio']) for (const ext of ['js', 'wasm']) {
  const f = `${kind}_wasm_module_internal.${ext}`
  cpSync(resolve(import.meta.dirname, `node_modules/@mediapipe/tasks-${kind}/wasm`, f), resolve(destino, f))
}

/** Distinta en cada compilación: la web compara la suya con version.json para avisar de que hay otra. */
const version = randomUUID()

/** Fecha y hora del push que se publica: la da GitHub Actions. En local, o al publicar a mano, la del último commit. */
function pushDate(): string {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? '', 'utf8'))
    if (event.head_commit) return new Date(event.repository.pushed_at * 1000).toISOString()
  } catch { /* fuera de GitHub Actions */ }
  try { return new Date(execSync('git log -1 --format=%cI', { encoding: 'utf8' }).trim()).toISOString() }
  catch { return new Date().toISOString() }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version), __PUSHED_AT__: JSON.stringify(pushDate()) },
  plugins: [{
    name: 'version',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) }) },
  }],
  base: './', // rutas relativas: funciona en /mi-karaoke/ y en cualquier otra carpeta
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0, // Phaser no sabe leer los SVG incrustados por Vite
    chunkSizeWarningLimit: 1700, // Phaser
    rolldownOptions: {
      input: {
        menu: resolve(import.meta.dirname, 'index.html'),
        cantar: resolve(import.meta.dirname, 'cantar/index.html'),
        bailar: resolve(import.meta.dirname, 'bailar/index.html'),
        depurar: resolve(import.meta.dirname, 'bailar/depurar.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
})
