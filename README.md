# Mi karaoke

Dos modos con el mismo estilo, en https://edwingamboa.github.io/mi-karaoke/

- **Cantá, ve** (`cantar/`): karaoke con YouTube, letras sincronizadas (LRCLIB) y puntuación por micrófono.
- **Bailá el lienzo, ve** (`bailar/`): el espacio empieza oscuro y se llena de luz al bailar. Manos, pies, cabeza y cadera pintan, cada una con el color y el patrón que lleva puestos el personaje. Se puede elegir entre un panda aventurero, un oso de anteojos rebelde, un jaguar futbolista, una coneja dulce, una rana chistosa y una gata misteriosa. Los colores salen de cuatro paletas, de un dado sorpresa o de una paleta propia de 1 a 6 colores que se escogen tocándolos. Pensado para una niña de 6 años y su familia: no se puede perder.

En Bailá el lienzo, ve, cada parte del cuerpo es un pincel: la punta está donde apunta el brazo, la pierna o la cabeza, y deja una pincelada seguida mientras se mueve. El mismo gesto pinta siempre en el mismo sitio; estirado llega cerca del borde y doblado se queda hacia el centro. Cada parte tiene su zona, así que ninguna tapa lo de otra: las manos, arriba a los lados; la cabeza, arriba en medio; la cadera, toda la franja del centro; los pies, abajo. La velocidad solo cambia el grosor. La cadera empieza a la altura de la del personaje y sube de franja cuando la suya está llena. Los temblores y los gestos muy pequeños no pintan, para que no queden puntos sueltos.

Además, cada movimiento dibuja su figura donde haya más hueco:

| Movimiento | Figura |
| --- | --- |
| Olas (un brazo sube mientras el otro baja) | dos olas de lado a lado |
| Los dos brazos arriba y abajo, varias veces | montañas |
| Los dos brazos arriba | arcoíris |
| Menear la cadera | un ocho acostado |
| Dar una vuelta | espiral doble |
| Saltar | cohete arriba y ondas abajo |
| Agacharse | ondas de agua con los pies |
| Paso, inclinación o pierna abierta a un lado | olas de la cadera y del pie hacia allá |

Repetir el mismo movimiento da menos figuras que variar. Cada cuadro pide un poco más: trazos más finos. Al llenarse, los huecos se completan por detrás de los trazos, el cuadro vuela a la esquina y en el mismo instante empieza otro, con colores nuevos, hasta que acaba la canción: el baile no se corta. El personaje celebra solo al final. El que quede a medias se guarda tal como está, sin rellenarlo, salvo que apenas tenga unos trazos (menos del 20 %). Al final se ven todos los collages. No se guardan: al salir se pierden.

### Tu música

Con **Tu música** la canción suena fuera de la tablet (un parlante, el equipo de sonido, otro celular) y el juego la escucha por el micrófono. El personaje rebota con el ritmo, la luz late suave y los gestos que caen a tiempo pintan más grueso y más brillante; fuera de ritmo se pinta como siempre. Las rayitas del panel muestran lo que entra por el micrófono: grises si es solo ruido, cian cuando reconoce música. Distingue música de voces, risas y aplausos, así que empieza con la canción y acaba sola unos 4 segundos después si queda todo en silencio, o unos 7 si la gente sigue hablando; también con **Terminar**. Con una lista de reproducción sin pausas sigue de una canción a otra; al final se ven los últimos 12 cuadros.

Va mejor con golpe marcado (reguetón, salsa choke, pop, electrónica). Si no encuentra el ritmo, sigue el volumen.

### Música de esta tablet

Con **Música de esta tablet** la canción suena en el mismo aparato desde otra app (Música, Spotify…): se pone ahí, se vuelve a la web y a bailar. No usa el micrófono, porque en iPad abrirlo pausa las demás apps. Por eso no hay ritmo ni se sabe cuándo acaba: se termina con **Terminar**.

### Trazos

Junto a los colores se escoge el trazo: curvas, rectas, zigzag, rizos, estrellas, corazones o burbujas. Con el dado (al empezar viene así) cada parte del cuerpo lleva uno distinto y cambian en cada cuadro. Solo cambia el dibujo: el sitio, el grosor y lo que se da por pintado son los mismos. Están en `src/bailar/visuals/strokes.ts`.

## Preparar Bailá el lienzo, ve (una persona adulta, una vez)

1. Abre la web en Chrome y toca **Bailá el lienzo, ve › Buscar canción**. Busca por nombre o pega un enlace de YouTube; al elegirla queda guardada en la lista.
2. Vuelve a la lista y toca **Ajustes**. Ahí se quitan canciones y se prueba la cámara.
3. Toca **Dar permiso y probar** y acepta la cámara. La primera vez descarga unos 20 MB.
4. Apoya la tablet en horizontal, a la altura del pecho de la niña, con unos 2 m libres delante.

Desde ahí ella puede elegir canción, personaje, colores y trazos, jugar y repetir sola. El juego dura lo que la canción: conviene no elegir videos muy largos.

## Privacidad

- La imagen de la cámara se analiza en el dispositivo. No se graba, guarda ni envía. El hilo que la recibe tiene bloqueadas las peticiones a otras webs.
- El micrófono solo se usa en Cantar y en **Tu música**. En Tu música el sonido se analiza en el dispositivo, no se graba, guarda ni envía, y el micrófono se apaga al terminar.
- El modelo y MediaPipe se sirven desde esta misma web. `@mediapipe/tasks-vision` está fijado en **0.10.35 a propósito**: desde la 1.0 envía métricas de uso a Google. No lo actualices sin revisar eso.
- Para saber si lo que suena es música se usa el modelo YAMNet con `@mediapipe/tasks-audio` 0.10.35, también servidos desde esta web y también fijados a propósito. El hilo que oye tiene bloqueadas las peticiones a otras webs.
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
| `body` | cámara y pose → lanzamientos de luz de cada parte del cuerpo, movimientos y energía |
| `music` | reproductor de YouTube, o la música de la sala por el micrófono → estado, tiempo y golpe |
| `rules` | qué está lleno, niveles y dónde falta luz |
| `visuals` | el cuadro (lienzo 2D), colores y ropa, y la escena de Phaser delante |

`node tests/playtest/run.cjs <url> <carpeta> [tablet|movil|vertical] [personaje 1–6]` juega una partida completa con una niña y un YouTube simulados y guarda capturas (necesita Playwright). Comprueba el recorrido, no el rendimiento ni la detección real.

`node tests/playtest/room.cjs <url> <carpeta> [tablet|movil|vertical]` hace lo mismo con Tu música y un micrófono simulado. `here.cjs <url> <carpeta>` prueba Música de esta tablet.

### Probar en la tablet

La cámara exige **https**. Dos formas:

- **Web publicada**: sube a `main` y abre la dirección de arriba.
- **Con cable**: activa la depuración USB, ejecuta `npm run dev`, abre `chrome://inspect` en el ordenador, añade el reenvío de puerto `5173` → `localhost:5173` y abre `http://localhost:5173/` en la tablet (localhost cuenta como seguro).

### Publicar

Cada push a `main` prueba, compila y publica (`.github/workflows/publicar.yml`). En **Settings › Pages › Source** debe estar elegido **GitHub Actions**.

Cada compilación lleva un identificador que también queda en `version.json`. La web lo consulta al abrir, cada minuto y al volver a ella; si cambió, ofrece **Actualizar** (`src/shared/version.ts`). El aviso solo sale en el menú y al elegir canción, nunca mientras se canta o se baila. `node tests/playtest/version.cjs <url> <carpeta>` lo comprueba sobre la versión compilada.

### Ajustar la detección

Todos los umbrales están en `src/bailar/body/config.ts`, en «alturas» de la persona, así que valen para cualquier estatura y distancia. Para verlos en vivo: **Ajustes › Pantalla de depuración**, que muestra cada medida junto a su umbral.

| Si pasa esto | Cambia |
| --- | --- |
| No cuenta las vueltas | baja `spin.degrees`; si se dan muy despacio, sube `spin.pauseMs` |
| No cuenta los pasos a los lados, o cuenta de más | baja o sube `side.distance` |
| No cuenta al abrir una pierna a un lado, o cuenta de más | baja o sube `leg.distance` |
| No cuenta saltos pequeños | baja `jump.hipRise` y `jump.ankleRise` |
| Cuenta saltos que no son | sube `jump.ankleRise` o `jump.minUpSpeed` |
| Cuesta que cuente agacharse | baja `squat.hipDrop` |
| Pinta con muy poco movimiento, o estando quieta | sube `brushes.step` |
| Cuesta que pinte alguna parte del cuerpo | baja su `brushes.step` |
| La cadera pinta sola, sin menearla | sube `brushes.step.hip` |
| El meneo de cadera llega poco a los lados | sube `brushes.sway` |
| La luz se queda corta | baja `brushes.arm` o sube `brushes.far` |
| Los trazos tiemblan, o van con retraso | sube o baja `brushes.tipTauMs` |
| No reconoce olas, brazos arriba y abajo o cadera | baja `wave.size`, `pump.size` o `hips.size` |
| Las patadas pintan demasiado arriba | baja `brushes.legTurn` |
| La energía sube muy poco | baja `energy.fullSpeed` |
| Sube estando quieta | sube `energy.noiseSpeed` |

Tu música se ajusta en `src/bailar/music/config.ts`:

| Si pasa esto | Cambia |
| --- | --- |
| No se entera de que suena música | baja `music.start` |
| Tarda en acabar al parar la música | baja `music.endAfter` y `music.endAfterSilence` |
| Se acaba a mitad de una canción | sube `music.endAfter`, o baja `music.sure` |
| El reconocedor no carga y empieza o acaba mal | `floor`, `drop`, `dropNoBeat` y `endAfter` (por volumen) |
| El rebote va adelantado o atrasado | baja o sube `micDelay` |
| Le cuesta encontrar el ritmo | baja `trust.on` |

Para añadir un personaje: sus dibujos en `src/bailar/visuals/art/<nombre>/` y una línea en `characters.ts`.

Dificultad de los cuadros y zonas de cada parte: `src/bailar/rules/config.ts`. Si los llena demasiado rápido, baja `radius`; si se le hace largo, súbelo. `strong` es cuánto más grueso pinta un gesto fuerte, y qué cuenta como fuerte está en `brushes.strong`, en `body/config.ts`.

### Si la cámara se congela

Safari en iPad puede parar el video aunque la cámara siga encendida. `body/watchdog.ts` lo vigila: si no llegan imágenes reanuda el video, luego abre la cámara otra vez, y si el detector no contesta arranca otro (desde el segundo fallo, sin gráfica). Mientras tanto el juego espera y no se pierde el cuadro. Tras tres intentos avisa. Los tiempos están en `watchdog`, en `body/config.ts`.

`node tests/playtest/rescue.cjs <url> <carpeta>` provoca esos fallos en Chromium; no sustituye a probarlo en un iPad.

## Limitaciones conocidas

- **Sin probar en una tablet real**: ni los fps, ni la detección con una niña bailando, ni la voz.
- Los anuncios de YouTube no se pueden quitar desde aquí: sus condiciones no lo permiten y su reproductor está aislado de esta web. YouTube no avisa de ellos. El juego espera cuando el tiempo de la canción no avanza, que es lo que ocurre durante uno.
- Algunos videos no se dejan insertar. Casi siempre se detecta al añadirlos; si no, se avisa al jugar.
- Si Chrome no deja que la música empiece sola, aparece un botón ▶ grande; si no basta, hay que tocar el del video.
- Una sola persona. Si hay varias, sigue a una y puede cambiar de una a otra.
- Con poca luz, ropa muy holgada o a contraluz detecta peor.
- La voz depende de que el dispositivo tenga una en español. Sin ella quedan los dibujos.
- Buscar canciones no tiene barrera: se puede llegar a cualquier video de YouTube. El filtro estricto solo se aplica si guardas una clave de YouTube en Cantar.
- La búsqueda sin clave usa servicios públicos que a veces no responden; siempre queda pegar el enlace.
- Los ajustes están abiertos a cualquiera: ahí se pueden quitar canciones.
- El ritmo solo se sigue con Tu música: el reproductor de YouTube no deja analizar su sonido.
- Los giros están probados con una persona simulada, no con una de verdad girando. De espaldas, el detector ve peor los brazos y la luz de las manos puede fallar un momento.
- El principio y el final de la música se midieron con 26 canciones reales y ruidos de casa, tratados para sonar como desde el otro lado de la sala, no con el micrófono de una tablet. Con música muy bajita puede tardar en empezar. El ritmo está probado con sonidos sintéticos. En ritmos sincopados puede marcar el doble o la mitad, y los gritos y saltos fuertes cerca lo confunden. La música tiene que sonar fuera de la tablet.
- La dificultad está ajustada con bailes simulados, no con una niña de verdad.
