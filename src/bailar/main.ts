import { icon } from '../shared/icons'
import { songCard } from '../shared/songs'
import { buzz } from '../shared/ui'
import { watchVersion } from '../shared/version'
import { keepAwake } from '../shared/wakelock'
import { setupSettings } from './settingsPanel'
import { Body, CameraError, type FrameHint } from './body'
import { setupFind } from './find'
import { CAMERA_MESSAGES, HINT_MESSAGES, MIC_MESSAGES, MUSIC_MESSAGES } from './messages'
import { keepSession, openShare, posed, setupAlbum } from './album'
import { setupMixer } from './mixer'
import { MicError, Music, RoomMusic, type Source } from './music'
import { Groove } from './rules/groove'
import { Painting } from './rules/painting'
import { STROKE_CHOICES, STROKE_NAMES, strokeIcon } from './visuals/strokes'
import { listSongs, loadSettings, saveSettings, type Song } from './songs'
import { hush, onSpeaking, say, sfx, unlock } from './sound'
import { TricksUi } from './tricks'
import { FINAL_POSE, medal, trickArt } from './tricks/catalog'
import { Visuals } from './visuals'
import { artUrl, CHARACTER_IDS, CHARACTERS } from './visuals/characters'
import { PALETTE_IDS, PALETTES, PALETTE_NAMES, RAINBOW_WHEEL, wheel } from './visuals/outfit'
import { headwearSvg } from './visuals/wardrobe'

/* Une los módulos: aquí está el recorrido de la partida, no la lógica de cada parte. */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const show = (id: string, on: boolean) => $(id).classList.toggle('hide', !on)

type Screen = 'list' | 'space' | 'loading' | 'calibrating' | 'playing' | 'posing' | 'end' | 'problem'
const COVERS: Partial<Record<Screen, string>> = { space: 'space', loading: 'wait', calibrating: 'calib', posing: 'pose', end: 'end', problem: 'problem' }

const body = new Body($<HTMLVideoElement>('cam'))
const music = new Music($('player'))
const room = new RoomMusic()
/** La música de esta partida: YouTube o la que suena en la sala. */
let source: Source = music
const own = () => source === room
let visuals: Visuals | null = null
let screen: Screen = 'list'
let song: Song | null = null
let painting: Painting | null = null
let personVisible = true
let musicWaitSince = 0
/** Pausa pedida con el botón. */
let paused = false

onSpeaking((on) => source.duck(on))
const settingsPanel = setupSettings(body, renderList)
setupFind((s) => choose(s))
const tricks = new TricksUi()
setupAlbum()
const mixer = setupMixer(renderPalettes)

/** Solo al escoger canción: nunca interrumpe un baile. */
const paintUpdate = watchVersion(() => screen === 'list')

function go(next: Screen): void {
  screen = next
  paintUpdate()
  show('list', next === 'list')
  show('play', next !== 'list')
  for (const [s, id] of Object.entries(COVERS)) show(id, s === next)
  if (next !== 'playing') tricks.clear()
  show('music', false)
  show('mix', false)
  // Con música propia no se sabe cuándo acaba: hace falta poder terminar.
  show('restart', next === 'end' || (next === 'playing' && !own()))
  show('done', next === 'playing' && own())
  show('player', !own())
  show('ear', own())
  $<HTMLButtonElement>('pause').disabled = next !== 'playing'
  paused = false
  paintPause(false)
  if (next === 'playing' || next === 'posing' || next === 'end') visuals?.wake()
  else visuals?.sleep()
}

/* ---------- elegir canción ---------- */

function renderList(): void {
  const songs = listSongs()
  show('songs', songs.length > 0)
  show('empty', songs.length === 0)
  $('songs').replaceChildren(...songs.map((s) => songCard(s, () => choose(s))))
}

function choose(s: Song): void {
  song = s
  source = music
  openSpace()
  void music.cue(s.id) // al final: si falla, su aviso es lo último que se oye
}

/** Música propia: suena en un parlante y la tablet la escucha. */
function chooseOwn(): void {
  music.pause()
  source = room
  openSpace()
}

function openSpace(): void {
  unlock()
  go('space')
  renderCharacters()
  renderPalettes()
  renderStrokes()
  body.load().catch(() => {}) // adelanta la descarga; si falla se avisa al empezar
  visuals ??= new Visuals($('game'), body)
  say(`${own() ? 'Poné tu música en un parlante. ' : ''}Apartá las cosas para tener sitio. Escogé quién baila, tus colores y tus esponjas, y tocá el botón rosa.`)
}

/** Colores de muestra; jugando manda la paleta. */
const HEAD_COLORS = ['#ffe14d', '#ff3b4e', '#00f0ff', '#ff6fb5', '#ff8a3d', '#a07bff']
function renderCharacters(): void {
  const { character } = loadSettings()
  $('characters').replaceChildren(...CHARACTER_IDS.map((id, i) => {
    const b = document.createElement('button')
    const img = document.createElement('img')
    img.src = artUrl(id, id === character ? 'head-happy' : 'head')
    img.alt = ''
    b.append(img)
    b.insertAdjacentHTML('beforeend', headwearSvg(CHARACTERS[id].headwear, HEAD_COLORS[i]))
    b.setAttribute('role', 'radio')
    b.setAttribute('aria-checked', String(id === character))
    b.setAttribute('aria-label', CHARACTERS[id].name)
    b.onclick = () => { saveSettings({ character: id }); renderCharacters(); say(`¡${CHARACTERS[id].name}!`) }
    return b
  }))
}

/** Cuatro paletas, un dado (colores nuevos en cada cuadro) y la propia. */
function renderPalettes(): void {
  const { palette, mine } = loadSettings()
  $('palettes').replaceChildren(...PALETTE_IDS.map((id) => {
    const b = document.createElement('button')
    b.style.backgroundImage = id === 'random' ? RAINBOW_WHEEL : wheel(id === 'mine' ? mine : PALETTES[id])
    b.setAttribute('role', 'radio')
    b.setAttribute('aria-checked', String(id === palette))
    b.setAttribute('aria-label', PALETTE_NAMES[id])
    if (id === 'random') b.innerHTML = icon('dice')
    if (id === 'mine') { b.className = 'mine'; b.innerHTML = icon('palette') }
    b.onclick = () => {
      if (id === 'mine') { if (mine.length) saveSettings({ palette: id }); mixer.open(); return }
      saveSettings({ palette: id }); renderPalettes(); sfx.star()
    }
    return b
  }))
}

/** El dado (trazos nuevos en cada cuadro) y los demás. Dice el nombre: se escoge sin leer. */
function renderStrokes(): void {
  const { stroke } = loadSettings()
  $('strokes').replaceChildren(...STROKE_CHOICES.map((id) => {
    const b = document.createElement('button')
    b.innerHTML = id === 'random' ? icon('dice') : strokeIcon(id)
    b.setAttribute('role', 'radio')
    b.setAttribute('aria-checked', String(id === stroke))
    b.setAttribute('aria-label', STROKE_NAMES[id])
    b.onclick = () => { saveSettings({ stroke: id }); renderStrokes(); say(`¡${STROKE_NAMES[id]}!`) }
    return b
  }))
}

function backToList(): void {
  // Salir a mitad de un baile no pierde los cuadros.
  if (screen === 'playing' && painting && visuals) { leaving = true; if (painting.enough) painting.finish(); else void keepSession(visuals.collages); leaving = false }
  if (posing) { posing = null; void keepSession(visuals!.collages) } // se fue sin posar: quedan los cuadros
  hush()
  painting = null
  source.pause()
  room.stop()
  body.stop()
  renderList()
  go('list')
}

/* ---------- cámara y calibración ---------- */

async function prepare(): Promise<void> {
  unlock()
  go('loading')
  $('waitText').textContent = 'Preparando la cámara…'
  void keepAwake()
  // Antes que la cámara: en iPad, abrir el micrófono después puede congelar el video.
  if (own()) {
    try { await room.listen() } catch (e) {
      if (screen === 'loading') problem('mic', MIC_MESSAGES[e instanceof MicError ? e.kind : 'busy'], prepare)
      return
    }
    if (screen !== 'loading') return
  }
  try {
    await Promise.all([body.start(), visuals?.ready])
  } catch (e) {
    if (screen === 'loading') problem('cam', CAMERA_MESSAGES[e instanceof CameraError ? e.kind : 'busy'], prepare)
    return
  }
  if (screen !== 'loading') { if (screen === 'list') body.stop(); return } // salió mientras cargaba
  paintMirror()
  lastHint = undefined
  body.calibrate()
  go('calibrating')
  say('Ponete de pie, que se vea todo tu cuerpo.')
}

function paintMirror(): void {
  const mirror = $<HTMLVideoElement>('mirror')
  mirror.srcObject = body.stream
  mirror.play().catch(() => {})
}
// La cámara se abrió sola otra vez: el espejo necesita la nueva.
body.on('reopened', () => { if (screen === 'calibrating') paintMirror() })
let cameraStalled = false
body.on('stalled', (on) => {
  cameraStalled = on
  show('camBack', on)
  visuals?.setStalled(on)
})

let lastHint: FrameHint | null | undefined
let hintSaidAt = 0
const HINT_ICONS: Record<FrameHint, string> = { nobody: 'dance', stepBack: 'dance', moveLeft: 'left', moveRight: 'right' }

body.on('calibration', ({ progress, hint }) => {
  if (screen !== 'calibrating') return
  $('shapeFill').style.strokeDasharray = `${progress * 100} 100`
  if (hint === lastHint) return
  lastHint = hint
  $('where').classList.toggle('ok', !hint)
  $('whereIcon').innerHTML = icon(hint ? HINT_ICONS[hint] : 'star')
  $('whereText').textContent = hint ? HINT_MESSAGES[hint] : '¡Muy bien! Quedate ahí'
  // La voz no repite cada cambio pequeño.
  if (hint && performance.now() - hintSaidAt > 5000) { hintSaidAt = performance.now(); sayHint(hint) }
})

const sayHint = (h: FrameHint) => say(h === 'moveLeft' || h === 'moveRight' ? 'Movete un poquito hacia la flecha' : HINT_MESSAGES[h])

/* ---------- pintar bailando ---------- */

body.on('calibrated', () => {
  if (screen !== 'calibrating') return
  $<HTMLVideoElement>('mirror').srcObject = null
  startPainting()
})

function startPainting(): void {
  go('playing') // antes: el cuadro toma la forma del hueco
  const p = (painting = new Painting(visuals!.aspect, undefined, undefined, loadSettings().changes))
  body.setCanvas(visuals!.aspect)
  personVisible = true
  const { palette, character, mine, stroke } = loadSettings()
  visuals!.attach(p, palette, character, mine, stroke)
  // Bailando no se habla, salvo si se sale de la cámara: lo demás lo cuentan las animaciones.
  p.on('stuck', () => tricks.suggest())
  p.on('badge', (e) => tricks.won(e.id, e.challenge, e.change.challenge))
  p.on('picture', (e) => {
    tricks.fresh(e.challenge, e.number === 1, e.change.challenge, own())
    groove.reset()
  })
  p.on('full', () => tricks.inviteTurn())
  p.on('soon', () => tricks.idea())
  p.on('completed', () => sfx.star())
  p.on('finished', finish)
  musicWaitSince = performance.now()
  source.playFromStart()
  p.start()
  say(`${own() && !room.hears ? '¡Poné la música y bailá' : '¡Bailá'} el lienzo, ve! Pintá tu cuadro y, cuando te guste, date una vueltica.`)
}

/** Se va a la lista sin ver el final. */
let leaving = false

function finish(): void {
  const { collages } = visuals!
  if (leaving) { void keepSession(collages); return }
  source.pause()
  room.stop()
  if (!collages.length) { showEnd(); return }
  posing = { left: POSE_MS, waited: 0 }
  count = 0
  paintPose(0)
  go('posing')
  say('¡Y ahora, tu pose final! ¡Hacela y no te movás!')
}

/* ---------- la pose final ---------- */

/** Tiempo para oírlo y pensarla, y luego 3, 2, 1. */
const POSE_MS = 6000
const COUNT_FROM = 3
/** Si no se ve a nadie, no se espera más: el final sale sin pose. */
const POSE_WAIT_MS = 15000
let posing: { left: number; waited: number } | null = null
let count = 0

function paintPose(n: number): void {
  $('poseArt').innerHTML = n ? `<i>${n}</i>` : trickArt(FINAL_POSE)
}

function stepPose(ms: number): void {
  if (!posing) return
  posing.waited += ms
  if (personVisible && !cameraStalled) posing.left -= ms
  visuals!.setPosing(Math.max(0, posing.left / POSE_MS))
  const n = Math.ceil(posing.left / 1000)
  if (n !== count && n > 0 && n <= COUNT_FROM) { count = n; paintPose(n); sfx.hit() }
  if (posing.left <= 0 || posing.waited > POSE_WAIT_MS) void takePose()
}

/** La foto es del personaje, nunca de la cámara. */
async function takePose(): Promise<void> {
  if (!posing) return
  const posed = posing.left <= 0 || (personVisible && !cameraStalled)
  posing = null
  const { collages } = visuals!
  if (posed) await visuals!.shootPose().catch((e) => console.warn('No se pudo poner la pose', e))
  if (screen === 'posing' && visuals!.collages === collages) showEnd()
  else void keepSession(collages) // se fue justo en ese momento
}

/* ---------- final ---------- */

function showEnd(): void {
  const { collages } = visuals!
  const at = Date.now()
  const kept = keepSession(collages, at)
  // Las fotos se preparan antes: el menú de compartir solo se abre si están listas al tocar.
  const share = $('shareEnd')
  share.classList.toggle('hide', !collages.length)
  share.onclick = null
  void kept.then((pictures) => { share.onclick = () => openShare(pictures, at) })
  const gallery = $('gallery')
  gallery.replaceChildren(...collages.map((c, i) => {
    const cell = document.createElement('div')
    cell.style.animationDelay = `${0.2 + i * 0.25}s`
    cell.append(posed(c))
    if (c.badges.length) cell.insertAdjacentHTML('beforeend', `<p>${c.badges.map(medal).join('')}</p>`)
    return cell
  }))
  visuals!.party()
  go('end')
  fitGallery()
  sfx.win()
  say(!collages.length ? '¡Qué buena canción! ¿Bailamos otra?' : collages.length > 1 ? `¡Mirá los ${collages.length} cuadros que pintaste bailando! ¿Hacemos más?` : '¡Mirá el cuadro que pintaste bailando! ¿Hacemos otro?')
}

/** El tamaño más grande con el que caben todos los collages. */
function fitGallery(): void {
  const gallery = $('gallery')
  const shots = [...gallery.querySelectorAll('canvas')]
  if (!shots.length || !gallery.clientHeight) return
  const a = shots[0].width / shots[0].height
  const gap = Math.max(8, gallery.clientHeight * 0.05)
  const size = (n: number) => {
    const rows = Math.ceil(shots.length / n)
    return Math.min((gallery.clientWidth - gap * n) / n, ((gallery.clientHeight - gap * rows) / rows) * a)
  }
  const best = Math.max(...shots.map((_, i) => size(i + 1)))
  gallery.style.setProperty('--w', `${Math.floor(best)}px`)
  gallery.style.setProperty('--gap', `${Math.floor(gap * 0.9)}px`)
}
new ResizeObserver(fitGallery).observe($('gallery'))

body.on('trick', (t) => { if (running() && painting?.trick(t) && !own()) sfx.star() })
const groove = new Groove()
// Con YouTube no hay ritmo que seguir: su audio no se puede escuchar.
body.on('accent', (a) => { if (running() && own() && groove.add(a, room.beatAt(a.t))) painting?.win('groove') })
body.on('throw', (t) => { if (running()) painting?.throw(t, own() && room.onBeat) })
body.on('movement', (m) => { if (running() && m === 'spin') painting?.turn() })
body.on('presence', ({ visible, hint }) => {
  personVisible = visible
  if (screen !== 'playing' && screen !== 'posing') return
  if (visible) hush() // ya volvió: no se le sigue llamando
  else { currentHint = hint ?? 'nobody'; remindAt = performance.now() }
})

let currentHint: FrameHint = 'nobody'
/** Cuándo toca repetir en voz alta cómo volver. */
let remindAt = 0

/** El juego solo avanza si la canción suena, se ve a alguien y la página está delante. */
const running = () => screen === 'playing' && personVisible && !cameraStalled && !paused && source.state === 'playing' && !document.hidden

let last = performance.now()
requestAnimationFrame(function loop(t) {
  const dt = Math.min(Math.max(0, t - last), 250) / 1000
  last = t
  if ((screen === 'playing' || screen === 'posing') && !personVisible && t >= remindAt) { remindAt = t + 7000; sayHint(currentHint) }
  if (screen === 'posing') stepPose(dt * 1000)
  if (screen === 'playing') {
    if (running()) painting?.update(dt)
    if (source.state === 'playing') musicWaitSince = t
    if (source.duration) visuals?.setTime(source.time / source.duration)
    show('toPlayer', !paused)
    show('pauseTricks', paused)
    $('musicText').textContent = paused ? 'Pausa' : own() ? 'Poné la música en el parlante' : 'Esperando a la música'
    show('music', screen === 'playing' && (paused || t - musicWaitSince > 2500))
    const on = source.state === 'playing' && !paused
    if (on !== $('pause').classList.contains('on')) paintPause(on)
  }
  requestAnimationFrame(loop)
})

music.on('state', (s) => { if (s === 'ended' && screen === 'playing' && !own()) painting?.finish() })
room.on('state', (s) => { if (s === 'ended' && screen === 'playing') painting?.finish(room.sinceMusic) })
/* Ecualizador: gris si solo hay ruido, cian cuando reconoce música. */
const EQ_BARS = 11
$('eq').replaceChildren(...Array.from({ length: EQ_BARS }, () => document.createElement('i')))
const eq = [...$('eq').children] as HTMLElement[]
room.on('sound', ({ bars, music: on }) => {
  eq.forEach((b, i) => b.style.setProperty('--v', bars[i].toFixed(2)))
  $('ear').classList.toggle('music', on)
  const text = room.listening ? (on ? '¡Oigo la música!' : 'Escuchando…') : 'Micrófono apagado'
  if (text !== $('earText').textContent) $('earText').textContent = text
})
room.on('pulse', (v) => { visuals?.setPulse(screen === 'playing' ? v : 0); $('earPulse').style.setProperty('--pulse', v.toFixed(3)) })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (screen === 'playing') source.pause(); hush(); void takePose() } else if (screen !== 'list') void keepAwake()
})

/* ---------- cuando algo va mal ---------- */

function problem(iconName: string, text: string, retry: () => void): void {
  hush()
  source.pause()
  room.stop()
  $('problemIcon').setAttribute('href', `#i-${iconName}`)
  $('problemText').textContent = text
  $('problemRetry').onclick = retry
  go('problem')
  say('Pide ayuda a una persona adulta')
}

music.on('error', (kind) => {
  if (own() || screen === 'list' || screen === 'posing' || screen === 'end') return
  problem(kind === 'offline' ? 'wifi' : 'music', MUSIC_MESSAGES[kind], () => song && choose(song))
})
body.on('error', (kind) => {
  if (screen === 'calibrating' || screen === 'playing') problem('cam', CAMERA_MESSAGES[kind], prepare)
})

room.on('error', (kind) => { if (screen === 'calibrating' || screen === 'playing') problem('mic', MIC_MESSAGES[kind], prepare) })

/* ---------- botones ---------- */

$('ready').onclick = () => void prepare()
$('again').onclick = () => void prepare()
// Reiniciar abre la cámara de cero: es lo que se toca cuando algo se quedó pegado.
$('restart').onclick = () => { hush(); source.pause(); body.stop(); void prepare() }
$('done').onclick = () => painting?.finish(own() ? room.sinceMusic : 0)
$('own').onclick = chooseOwn

function paintPause(on: boolean): void {
  $('pause').classList.toggle('on', on)
  $('pause').setAttribute('aria-label', on ? 'Pausa' : 'Seguir')
  $('pauseIcon').setAttribute('href', on || screen !== 'playing' ? '#i-pause' : '#i-play')
}
function resume(): void { paused = false; musicWaitSince = performance.now(); source.resume() }
$('resume').onclick = resume
$('pause').onclick = () => { if (source.state === 'playing' && !paused) { paused = true; hush(); source.pause() } else resume() }
// Todo lo que se toca responde.
document.addEventListener('click', (e) => { if ((e.target as Element).closest('button,a')) buzz(12) })
for (const id of ['quit', 'other', 'problemBack']) $(id).onclick = backToList
$('adult').onclick = settingsPanel.open

renderList()
