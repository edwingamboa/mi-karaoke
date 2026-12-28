# Mi karaoke

Web estática (Vite + TypeScript) en español con dos modos: `cantar/` («Cantá, ve») y `bailar/` («Bailá el lienzo, ve»). Las frases para la niña van en voseo caleño. Ver README.md.

- Antes de dar algo por hecho: `npm test && npm run build`. Los fallos de recursos solo salen en la versión compilada.
- Trabajar siempre en `main`: commit y push directos, sin ramas ni PR (regla del usuario). Cada push publica la web, así que antes tiene que pasar lo anterior.
- Los dos modos comparten aspecto: colores, botones e iconos van en `src/shared/`, no duplicados.
- En Bailar, «Tu música» es la opción principal; YouTube va segundo y avisa de que trae publicidad (petición del usuario).
- `body`, `music`, `rules`, `visuals` y `tricks` no se importan entre sí salvo tipos (y `figure.ts`); los une `src/bailar/main.ts`.
- Umbrales de detección solo en `src/bailar/body/config.ts`; dificultad de los cuadros en `src/bailar/rules/config.ts`.
- No actualizar `@mediapipe/tasks-vision` ni `@mediapipe/tasks-audio` de 0.10.35: desde la 1.0 envía métricas a Google.
- Nada encima del reproductor de YouTube, que debe medir al menos 200×200 px. No extraer audio.
- Spotify se retiró de Cantar a petición del usuario; el código está en el historial de git (commit `7eea285`).
- Para niños de 6 años: jugable sin leer, sin mensajes negativos, sin destellos rápidos.
- Bailar va por versiones: V1 hecha y rehecha como «llenar el espacio de luz» (sin retos, estrellas ni duración fija; giros y laterales añadidos después a petición del usuario: `body/travel.ts`); V2 ritmo empezada con «Tu música» (la música suena fuera y el micrófono saca el golpe: `music/room.ts`, `hearing.ts`, `beat.ts`, `ear.worker.ts` reconoce si es música, umbrales en `music/config.ts`; con YouTube no hay ritmo porque no se puede analizar su audio), V3 varios jugadores, V4 más contenido (la búsqueda ya está, compartida con Cantar en `src/shared/search.ts` y sin barrera de adultos, a petición del usuario). No adelantar funciones.
- Se pinta con esponjas (`visuals/strokes.ts` su forma, `visuals/sponges.ts` la huella): solo cambian el dibujo, no las reglas. El dado es el valor por defecto (petición del usuario).
- Insignias (petición del usuario, en lugar de los efectos especiales): las cinco (`rules/badges.ts`) valen en todos los cuadros y retos, una vez cada una por cuadro, haciendo su gesto (`body/tricks.ts`). Se celebran sin parar el baile y salen pequeñas sobre su cuadro al final. **Nunca modifican el dibujo**: es de quien baila. Cómo se enseñan, en `src/bailar/tricks/`.
- Personajes de Bailar: `visuals/characters.ts` (quiénes son), `visuals/wardrobe.ts` (gorros y prendas, que toman color de la paleta) y `visuals/art/<id>/`. Originales, sin copiar personajes con derechos.
- También se usa en iPad (Safari), donde la cámara puede congelarse sin avisar: la revive `body/watchdog.ts`. No cambiar la resolución de la cámara en marcha ni abrir el micrófono después que ella. Comprobar con `tests/playtest/rescue.cjs`.
- Se dibuja como con una esponja sobre un vidrio (petición del usuario: controlar el trazo, hasta escribir iniciales). Pintan solo manos, pies, cadera y cabeza, donde se ven sus esponjas, sobre el vidrio y detrás del personaje. `body/copy.ts` copia a la persona en el personaje y da el sitio de cada esponja; `body/brushes.ts` solo decide si está apoyada. Las de manos y pies van más lejos que las del personaje, pero estirarse del todo se queda al 80 % del camino al borde (`figure.arm` en `body/config.ts`): con más sensibilidad salían marcos sin querer. Lo que se sale del cuadro no pinta; no volver a frenarlo en el borde. El personaje, pequeño (`HERO` en `figure.ts`) y con brazos de largo fijo. Se probaron y no gustaron: estirarlo, hacerlo más grande (tapa el cuadro) y pegarle las esponjas a las manos. Nada de animaciones que retrasen el trazo. Bajar el brazo levanta la esponja; parar un instante la apoya. El trazo se suaviza poco, como en Procreate, sin cambiar su forma. No volver a zonas fijas ni a pintar «hacia donde apunta».
- Quien baila decide cuándo acaba su cuadro: dar una vuelta entera pasa al siguiente, al quedar otra vez de frente (petición del usuario). Nunca cambia solo ni se rellenan huecos. Casi vacío, la vuelta no lo cambia (`challenge.keepFrom` en `rules/config.ts`: 8 % con todo el cuerpo, menos en los retos).
- Retos (petición del usuario): desde el segundo cuadro se apagan partes al azar (todo el cuerpo, manos, pies, o caderita con manos o con pies; `rules/challenges.ts`). Lo apagado va en gris y no pinta. Cada reto tiene su grosor y sus metas, medidas: con menos partes se pinta mucho menos y la vuelta tiene que poder cambiar siempre.
- Todos los efectos que pintaban solos (remolinos, olas, montañas, salpicón, mariposa…) se quitaron; están en el historial (commit `d2016ef`).
- Los ajustes no llevan barrera de adultos (petición del usuario).
- Phaser es la versión 4; sus skills oficiales están en `.claude/skills/`.
