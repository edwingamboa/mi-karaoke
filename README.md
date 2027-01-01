# Mi karaoke

Dos modos con el mismo estilo, en https://edwingamboa.github.io/mi-karaoke/

- **Cantá, ve** (`cantar/`): karaoke con YouTube, letras sincronizadas (LRCLIB) y puntuación por micrófono. Las últimas 20 canciones cantadas quedan en el inicio, solo en el dispositivo; se quitan en **Canción**.
- **Bailá el lienzo, ve** (`bailar/`): el espacio empieza oscuro y se llena de luz al bailar. Manos, pies, cabeza y cadera pintan, cada una con el color y el patrón que lleva puestos el personaje. Se puede elegir entre un panda aventurero, un oso de anteojos rebelde, un jaguar futbolista, una coneja dulce, una rana chistosa y una gata misteriosa. Los colores salen de cuatro paletas, de un dado sorpresa o de una paleta propia de 1 a 6 colores que se escogen tocándolos. Pensado para una niña de 6 años y su familia: no se puede perder.

En Bailá el lienzo, ve, manos, pies, cadera y cabeza llevan cada una una esponja, como sobre un vidrio que está detrás del personaje. **Se ven moverse por el vidrio y pintan justo ahí**, así que se puede dibujar a propósito, hasta escribir unas iniciales. Las de manos y pies van más lejos que las del personaje, que nunca se estira. Con el brazo estirado casi se llega al borde; el resto se alcanza empinándose, saltando o dando un paso.

- **Levantar la esponja:** bajar el brazo. La bajada no se pinta, y la esponja desaparece del vidrio.
- **Apoyarla:** llevar la mano al sitio y parar un instante; se ve más grande y con un aro blanco. Si no se para, se apoya sola a los 0,7 segundos, para que bailando siempre pinte.
- Pies, cadera y cabeza pintan al moverse y se levantan al parar.
- La esponja de la cadera sale desde ella hacia donde se mueve, en cualquier dirección (también arriba y abajo): con círculos de cadera se dibujan círculos alrededor del personaje. Su alcance se ajusta en `figure.hip`, en `src/bailar/body/config.ts`.

El trazo se suaviza un poco: quita el temblor y redondea las curvas, sin cambiar la forma. Despacio, la mancha sale cargada; deprisa, algo más ancha, seca y rayada.

**Dar una vuelta entera trae un lienzo nuevo.** Quien baila decide cuándo le gusta su cuadro: mientras gira no se pinta, y al quedar de frente el cuadro vuela a la esquina, tal como quedó, y empieza otro lienzo vacío, con otro reto. El baile no se corta. Si apenas está pintado (menos del 8 % con todo el cuerpo; menos en los retos), la vuelta no lo cambia. El bote de colores muestra lo lleno que está; al llenarse, una tarjeta y unas flechas a los pies del personaje invitan a girar, pero nunca cambia solo.

**Retos.** Se empieza pintando con todo el cuerpo; cada lienzo nuevo trae un reto al azar que apaga algunas partes: solo manos, solo pies, caderita (con manos o con pies) o todo el cuerpo. Salen todos antes de repetir. Se anuncia con un dibujo animado; en el personaje, las partes apagadas se ven grises. Con menos partes la esponja es más gruesa, y lo pintado en cada reto cuenta según su propia meta. Se ajusta en `challenge`, en `src/bailar/rules/config.ts`.

**Ganar una insignia cambia los colores y las esponjas**, en el mismo lienzo y sin borrar nada.

En **Ajustes** hay cuatro interruptores para escoger qué cambia (colores, reto) al ganar una insignia y al dar la vuelta. Valen desde el siguiente baile. Lo de siempre está en `src/bailar/rules/changes.ts`.

**Insignias.** Se ganan haciendo su movimiento. Valen todas en todos los cuadros, también en los retos, una vez cada una por cuadro. Al ganar una se celebra arriba, sin parar el baile, y queda a la izquierda con las demás. Su efecto (salpicón, volcán, alas de mariposa, fuegos artificiales, su propia estatua o remolinos) sale un par de segundos detrás del personaje, en una capa aparte, medio transparente, que se desvanece: el dibujo no cambia ni se tapa. Al final, cada collage lleva las suyas, pequeñas.

| Insignia | Se gana |
|---|---|
| Salpicón | pegando un saltico |
| Volcán | agachándose y subiendo; un aro a los pies muestra cuánto se carga |
| Mariposa | cruzando los brazos y abriéndolos |
| Fuegos artificiales | aplaudiendo |
| Estatua | con los dos brazos arriba, sin moverse 1,5 segundos |
| Al ritmo | bailando unos segundos al compás; solo con «Tu música», porque el audio de YouTube no se puede escuchar |

Si pasa un rato sin pintar nada nuevo, se le da una idea para pintar o una tarjeta enseña una insignia que le falte. Todas, con su movimiento animado, están en el botón **Insignias** del inicio y de la pausa.

**La pose final.** Al acabar la canción (o con **Terminar**) se le pide, con una tarjeta y con la voz, que haga su pose: a los 3 segundos empieza un 3, 2, 1 y el personaje se queda con esa postura delante de cada cuadro, con los colores de ese cuadro. Es el personaje, nunca una foto de la cámara. El dibujo se guarda aparte, intacto, así que la pose se puede quitar cuando se quiera. Si no se ve a nadie durante 15 segundos, el final sale sin pose. Los tiempos están en `src/bailar/main.ts` (`POSE_MS`).

**Voz.** Guía antes de bailar (preparar el espacio, ubicarse, empezar) y al final, desde la pose. Durante el baile solo habla si alguien se sale de la cámara; lo demás se cuenta con animaciones.

El personaje celebra solo al final, cuando se ven todos los collages. El que quede a medias se guarda tal como está, salvo que esté casi vacío. Los cuadros de los últimos 19 bailes quedan en **Galería**, en el inicio, con su fecha y hora; tocar uno lo abre en grande y el interruptor **Pose** oculta al personaje. Salir a mitad de un baile también los guarda.

**Compartir.** Al final del baile, en cada baile de la galería y en cada cuadro en grande hay un botón que abre el menú de compartir del dispositivo. Con varios cuadros se elige entre mandarlos **sueltos** (se escogen tocándolos, hasta 10 a la vez) o en un **collage** con todos. El interruptor **Pose** pone o quita al personaje de delante (es el mismo de la galería: se comparte lo que se ve), e **Insignias** los pone en un marco blanco con sus insignias debajo, sin tapar el dibujo. Se ve tal como va a quedar, y se recuerda para la próxima. La web no los envía a ningún sitio: lo hace la app que se elija. Si el navegador no sabe compartir fotos, las descarga.

### Tu música

Con **Tu música** la canción suena fuera de la tablet (un parlante, el equipo de sonido, otro celular) y el juego la escucha por el micrófono. El personaje rebota con el ritmo, la luz late suave y los gestos que caen a tiempo pintan más grueso y más brillante; fuera de ritmo se pinta como siempre. Las rayitas del panel muestran lo que entra por el micrófono: grises si es solo ruido, cian cuando reconoce música. Distingue música de voces, risas y aplausos, así que empieza con la canción y acaba sola unos 4 segundos después si queda todo en silencio, o unos 7 si la gente sigue hablando; también con **Terminar**. Con una lista de reproducción sin pausas sigue de una canción a otra; al final se ven los últimos 12 cuadros.

Va mejor con golpe marcado (reguetón, salsa choke, pop, electrónica). Si no encuentra el ritmo, sigue el volumen.

### Colores

Hay ocho paletas hechas: neón, selva, atardecer, mar y, más sobrias y sin rosados, acero, tierra, fuego y cancha. Con el dado los colores cambian en cada cuadro. La paleta propia se escoge en una rueda: se arrastra el dedo, al soltar el color cae en uno de los seis botes, y la barra la oscurece o la aclara. Tocar un bote sirve para cambiarlo; tocarlo otra vez lo quita. Los tonos muy oscuros se aclaran un poco para que se vean. Están en `src/bailar/visuals/outfit.ts`.

### Esponjas

Junto a los colores se escoge la forma de la esponja: redonda, rayas, zigzag, caracoles, estrellas, corazones o burbujas. Con el dado (al empezar viene así) cada parte del cuerpo lleva una distinta y cambian en cada cuadro. Solo cambia el dibujo: el sitio, el grosor y lo que se da por pintado son los mismos. La lista está en `src/bailar/visuals/strokes.ts` y las huellas en `src/bailar/visuals/sponges.ts`.

## Preparar Bailá el lienzo, ve (una persona adulta, una vez)

1. Abre la web en Chrome y toca **Bailá el lienzo, ve**. Lo principal es **Tu música**: ponla en un parlante y no hay que preparar canciones. Si prefieres un video, toca **Buscar en YouTube** (puede traer publicidad): busca por nombre o pega un enlace de YouTube; al elegirla queda guardada en la lista.
2. Vuelve a la lista y toca **Ajustes**. Ahí se quitan canciones y se prueba la cámara.
3. Toca **Dar permiso y probar** y acepta la cámara. La primera vez descarga unos 20 MB.
4. Apoya la tablet en horizontal, a la altura del pecho de la niña, con unos 2 m libres delante.

Desde ahí ella puede elegir canción, personaje, colores y esponjas, jugar y repetir sola. El juego dura lo que la canción: conviene no elegir videos muy largos.

## Privacidad

- La imagen de la cámara se analiza en el dispositivo. No se graba, guarda ni envía. El hilo que la recibe tiene bloqueadas las peticiones a otras webs.
- El micrófono solo se usa en Cantar y en **Tu música**. En Tu música el sonido se analiza en el dispositivo, no se graba, guarda ni envía, y el micrófono se apaga al terminar.
- El modelo y MediaPipe se sirven desde esta misma web. `@mediapipe/tasks-vision` está fijado en **0.10.35 a propósito**: desde la 1.0 envía métricas de uso a Google. No lo actualices sin revisar eso.
- Para saber si lo que suena es música se usa el modelo YAMNet con `@mediapipe/tasks-audio` 0.10.35, también servidos desde esta web y también fijados a propósito. El hilo que oye tiene bloqueadas las peticiones a otras webs.
- Sin cuentas, analítica ni publicidad propia. YouTube es de Google: recibe las visitas a los videos y puede mostrar anuncios.
- Canciones y ajustes se guardan solo en el navegador (`localStorage`), igual que la galería (`IndexedDB`): dibujos, nunca imágenes de la cámara. En iPad, Safari puede borrarla si pasan varios días de uso sin abrir la web; añadirla a la pantalla de inicio lo evita.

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
| `body` | cámara y pose → trazos de la esponja de cada parte del cuerpo, movimientos y energía |
| `music` | reproductor de YouTube, o la música de la sala por el micrófono → estado, tiempo y golpe |
| `rules` | qué está lleno, niveles y dónde falta luz |
| `visuals` | el cuadro (lienzo 2D), colores y ropa, y la escena de Phaser delante |

`node tests/playtest/run.cjs <url> <carpeta> [tablet|movil|vertical] [personaje 1–6]` juega una partida completa con una niña y un YouTube simulados y guarda capturas (necesita Playwright). Comprueba el recorrido, no el rendimiento ni la detección real.

`node tests/playtest/room.cjs <url> <carpeta> [tablet|movil|vertical]` hace lo mismo con Tu música y un micrófono simulado.

### Probar en la tablet

La cámara exige **https**. Dos formas:

- **Web publicada**: sube a `main` y abre la dirección de arriba.
- **Con cable**: activa la depuración USB, ejecuta `npm run dev`, abre `chrome://inspect` en el ordenador, añade el reenvío de puerto `5173` → `localhost:5173` y abre `http://localhost:5173/` en la tablet (localhost cuenta como seguro).

### Publicar

Cada push a `main` prueba, compila y publica (`.github/workflows/publicar.yml`). En **Settings › Pages › Source** debe estar elegido **GitHub Actions**.

Cada compilación lleva un identificador que también queda en `version.json`. La web lo consulta al abrir, cada minuto y al volver a ella; si cambió, ofrece **Actualizar** (`src/shared/version.ts`). El aviso solo sale en el menú y al elegir canción, nunca mientras se canta o se baila. Al pie del menú sale la fecha y hora del push de la versión abierta (la pone `vite.config.ts`). `node tests/playtest/version.cjs <url> <carpeta>` lo comprueba sobre la versión compilada.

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
| Un giro cambia de cuadro sin querer | sube `spin.degrees` |
| Tarda en cambiar de cuadro tras la vuelta | baja `spin.settleMs` |
| La cadera o la cabeza pintan solas | sube `brushes.step.hip` o `brushes.step.head` |
| Las esponjas se van a los bordes, o cuesta llegar | sube o baja `figure.arm` y `figure.leg` |
| Un paso a un lado las mueve demasiado, o muy poco | baja o sube `figure.walk` |
| La esponja se levanta sin querer | baja `brushes.hang.up` o sube `brushes.restMs` |
| Queda una colita al bajar el brazo | baja `brushes.drop.nearSpeed` |
| Tarda en apoyarse, o se apoya antes de tiempo | baja o sube `brushes.touch.stillMs` y `afterMs` |
| Una palmada no cuenta, o cuenta sin darla | sube o baja `tricks.clap.near` |
| No reconoce los brazos cruzados | baja `tricks.wings.over` o `tricks.wings.holdMs` |
| Cuesta que salga la estatua | sube `tricks.statue.tolerance` o baja `tricks.statue.holdMs` |
| «Al ritmo» sale sin seguir la música, o cuesta ganarla | sube o baja `groove.together` en `src/bailar/rules/config.ts` |
| Los trazos tiemblan, o van con retraso | sube o baja `figure.tauMs` |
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

Cómo se pinta: `src/bailar/rules/config.ts`. `radius` es el grosor de la esponja; `challenge`, el grosor de cada reto, cuándo se invita a girar (`full`) y lo mínimo para que una vuelta cambie de cuadro (`keepFrom`). `strong` es cuánto más grueso pinta un gesto fuerte, y qué cuenta como fuerte está en `brushes.strong`, en `body/config.ts`.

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
