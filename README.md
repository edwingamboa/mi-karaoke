# Mi karaoke

Dos modos con el mismo estilo, en https://edwingamboa.github.io/mi-karaoke/

- **Cantar**: karaoke con YouTube o Spotify, letras sincronizadas (LRCLIB) y puntuación por micrófono.
- **Bailar**: la cámara ve el cuerpo y un panda rojo imita los movimientos. Pensado para una niña de 6 años y su familia: se premia moverse, no la precisión. No se puede perder.

## Preparar Bailar (una persona adulta, una vez)

1. Abre la web en Chrome y toca **Bailar › Buscar canción**. Busca por nombre o pega un enlace de YouTube; al elegirla queda guardada en la lista.
2. Vuelve a la lista y toca **Adultos** (pide una multiplicación). Ahí se quitan canciones y se elige la duración del baile.
3. Toca **Dar permiso y probar** y acepta la cámara. La primera vez descarga unos 20 MB.
4. Apoya la tablet en horizontal, a la altura del pecho de la niña, con unos 2 m libres delante.

Desde ahí ella puede elegir canción, jugar y repetir sola.

## Privacidad

- La imagen de la cámara se analiza en el dispositivo. No se graba, guarda ni envía. El hilo que la recibe tiene bloqueadas las peticiones a otras webs.
- El modelo y MediaPipe se sirven desde esta misma web. `@mediapipe/tasks-vision` está fijado en **0.10.35 a propósito**: desde la 1.0 envía métricas de uso a Google. No lo actualices sin revisar eso.
- Sin cuentas, analítica ni publicidad propia. YouTube es de Google: recibe las visitas a los videos y puede mostrar anuncios.
- Canciones y ajustes se guardan solo en el navegador (`localStorage`).

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173/
npm test         # detección, reglas, música y canciones
npm run build    # comprueba tipos y compila en dist/
```

`index.html` es el menú, `cantar/` el karaoke y `bailar/` el baile. Lo común está en `src/shared/`: las pautas de aspecto e interacción de los dos modos encabezan `theme.css`.

`src/bailar/` son cuatro módulos que se hablan por eventos tipados; `main.ts` los une:

| Módulo | Hace |
| --- | --- |
| `body` | cámara y pose → movimientos y energía (0–100) |
| `music` | reproductor de YouTube → estado y tiempo |
| `rules` | retos, estrellas y duración |
| `visuals` | escena de Phaser, personaje y efectos |

`node tests/playtest/run.cjs <url> <carpeta> [tablet|movil|vertical]` juega una partida completa con una niña y un YouTube simulados y guarda capturas (necesita Playwright). Comprueba el recorrido, no el rendimiento ni la detección real.

### Probar en la tablet

La cámara exige **https**. Dos formas:

- **Web publicada**: sube a `main` y abre la dirección de arriba.
- **Con cable**: activa la depuración USB, ejecuta `npm run dev`, abre `chrome://inspect` en el ordenador, añade el reenvío de puerto `5173` → `localhost:5173` y abre `http://localhost:5173/` en la tablet (localhost cuenta como seguro).

### Publicar

Cada push a `main` prueba, compila y publica (`.github/workflows/publicar.yml`). En **Settings › Pages › Source** debe estar elegido **GitHub Actions**.

### Ajustar la detección

Todos los umbrales están en `src/bailar/body/config.ts`, en «alturas» de la persona, así que valen para cualquier estatura y distancia. Para verlos en vivo: **Adultos › Pantalla de depuración**, que muestra cada medida junto a su umbral.

| Si pasa esto | Cambia |
| --- | --- |
| No cuenta saltos pequeños | baja `jump.hipRise` y `jump.ankleRise` |
| Cuenta saltos que no son | sube `jump.ankleRise` o `jump.minUpSpeed` |
| Cuesta que cuente agacharse | baja `squat.hipDrop` |
| La energía sube muy poco | baja `energy.fullSpeed` |
| Sube estando quieta | sube `energy.noiseSpeed` |

Ritmo de la partida y estrellas: `src/bailar/rules/config.ts`.

## Limitaciones conocidas

- **Sin probar en una tablet real**: ni los fps, ni la detección con una niña bailando, ni la voz.
- YouTube no avisa de los anuncios. El juego espera cuando el tiempo de la canción no avanza, que es lo que ocurre durante uno.
- Algunos videos no se dejan insertar. Casi siempre se detecta al añadirlos; si no, se avisa al jugar.
- Si Chrome no deja que la música empiece sola, aparece un botón ▶ grande; si no basta, hay que tocar el del video.
- Una sola persona. Si hay varias, sigue a una y puede cambiar de una a otra.
- Con poca luz, ropa muy holgada o a contraluz detecta peor.
- La voz depende de que el dispositivo tenga una en español. Sin ella quedan los dibujos.
- Buscar canciones no tiene barrera: se puede llegar a cualquier video de YouTube. El filtro estricto solo se aplica si guardas una clave de YouTube en Cantar.
- La búsqueda sin clave usa servicios públicos que a veces no responden; siempre queda pegar el enlace.
- La multiplicación solo protege los ajustes; no es un control parental.
- El baile no sigue el ritmo de la canción: eso es la V2.
