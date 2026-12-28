import { randomUUID } from 'node:crypto'
import { cpSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

/* MediaPipe se sirve desde la propia web (nada de CDN): copiamos su wasm a public/. */
const wasm = resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm')
const destino = resolve(import.meta.dirname, 'public/mediapipe')
mkdirSync(destino, { recursive: true })
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  cpSync(resolve(wasm, f), resolve(destino, f))
}

/** Distinta en cada compilación: la web compara la suya con version.json para avisar de que hay otra. */
const version = randomUUID()

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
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
