import { icon } from '../shared/icons'
import { buzz } from '../shared/ui'
import { keepAwake } from '../shared/wakelock'
import { setupAdults, thumb } from './adults'
import { Body, CameraError, type FrameHint, type Movement } from './body'
import { setupFind } from './find'
import { CAMERA_MESSAGES, HINT_MESSAGES, MUSIC_MESSAGES } from './messages'
import { Music } from './music'
import { Round } from './rules/round'
import { listSongs, loadSettings, type Song } from './songs'
import { hush, onSpeaking, say, sfx, unlock } from './sound'
import { Visuals } from './visuals'

/* Une los módulos: aquí está el recorrido de la partida, no la lógica de cada parte. */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const show = (id: string, on: boolean) => $(id).classList.toggle('hide', !on)

type Screen = 'list' | 'space' | 'loading' | 'calibrating' | 'playing' | 'end' | 'problem'
const COVERS: Partial<Record<Screen, string>> = { space: 'space', loading: 'wait', calibrating: 'calib', end: 'end', problem: 'problem' }

const body = new Body($<HTMLVideoElement>('cam'))
const music = new Music($('player'))
let visuals: Visuals | null = null
let screen: Screen = 'list'
let song: Song | null = null
let round: Round | null = null
let personVisible = true
let musicWaitSince = 0
/** Pausa pedida con el botón. */
let paused = false

onSpeaking((on) => music.duck(on))
const adults = setupAdults(body, renderList)
setupFind((s) => choose(s))

function go(next: Screen): void {
  screen = next
  show('list', next === 'list')
  show('play', next !== 'list')
  for (const [s, id] of Object.entries(COVERS)) show(id, s === next)
  show('music', false)
  show('restart', next === 'playing' || next === 'end')
  $<HTMLButtonElement>('pause').disabled = next !== 'playing'
  paused = false
  paintPause(false)
  if (next === 'playing' || next === 'end') visuals?.wake()
  else visuals?.sleep()
}

/* ---------- elegir canción ---------- */

function renderList(): void {
  const songs = listSongs()
  show('songs', songs.length > 0)
  show('findBtn', songs.length > 0)
  show('empty', songs.length === 0)
  $('songs').replaceChildren(...songs.map((s) => {
    const b = document.createElement('button')
    b.className = 'song'
    const img = document.createElement('img')
    img.src = thumb(s.id)
    img.alt = ''
    const name = document.createElement('span')
    name.textContent = s.title
    b.append(img, name)
    b.onclick = () => choose(s)
    return b
  }))
}

function choose(s: Song): void {
  song = s
  unlock()
  go('space')
  body.load().catch(() => {}) // adelanta la descarga; si falla se avisa al empezar
  visuals ??= new Visuals($('game'), body)
  say('Aparta las cosas para tener sitio. Cuando esté listo, toca el botón rosa.')
  void music.cue(s.id) // al final: si falla, su aviso es lo último que se oye
}

function backToList(): void {
  hush()
  round = null
  music.pause()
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
  try {
    await Promise.all([body.start(), visuals?.ready])
  } catch (e) {
    if (screen === 'loading') problem('cam', CAMERA_MESSAGES[e instanceof CameraError ? e.kind : 'busy'], prepare)
    return
  }
  if (screen !== 'loading') { if (screen === 'list') body.stop(); return } // salió mientras cargaba
  const mirror = $<HTMLVideoElement>('mirror')
  mirror.srcObject = body.stream
  void mirror.play()
  lastHint = undefined
  body.calibrate()
  go('calibrating')
  say('Ponte de pie, que se vea todo tu cuerpo.')
}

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
  $('whereText').textContent = hint ? HINT_MESSAGES[hint] : '¡Muy bien! Quédate ahí'
  // La voz no repite cada cambio pequeño.
  if (hint && performance.now() - hintSaidAt > 5000) { hintSaidAt = performance.now(); sayHint(hint) }
})

const sayHint = (h: FrameHint) => say(h === 'moveLeft' || h === 'moveRight' ? 'Muévete un poquito hacia la flecha' : HINT_MESSAGES[h])

/* ---------- ronda ---------- */

const CHALLENGE_VOICE: Record<Movement, string[]> = {
  armsUp: ['¡Arriba los brazos!', '¡Brazos arriba, toca las estrellas!', '¡Sube los brazos como un árbol gigante!'],
  jump: ['¡A saltar!', '¡Salta como una rana!', '¡Salta como una palomita de maíz!'],
  squat: ['¡Agáchate y sube!', '¡Agáchate como un patito, y arriba!', '¡Agáchate, que pasa un pájaro!'],
}
const REST_VOICE = ['Ahora suave, como las nubes', 'Despacito, como un pez en el agua', 'Muy suave, como una hoja en el viento']
const FINALE_VOICE = ['¡Fiesta final! ¡A bailar como quieras!', '¡Últimos pasos! ¡A bailar con todas tus ganas!']
/** Recorre las frases por turnos para que no se repitan seguidas. */
const turns = new Map<string[], number>()
const next = (list: string[]) => { const i = turns.get(list) ?? 0; turns.set(list, i + 1); return list[i % list.length] }
const COUNT = ['¡Una!', '¡Dos!', '¡Tres!', '¡Cuatro!']
const CHEERS = ['¡Genial!', '¡Qué bien bailas!', '¡Fantástico!', '¡Bravo!', '¡Súper!']
let rounds = 0

body.on('calibrated', () => {
  if (screen !== 'calibrating') return
  startRound()
})

function startRound(): void {
  const r = (round = new Round(loadSettings().roundSeconds, rounds++))
  personVisible = true
  visuals!.attach(r)
  r.on('challenge', ({ move }) => say(next(CHALLENGE_VOICE[move])))
  r.on('rest', () => say(next(REST_VOICE)))
  r.on('finale', () => { sfx.win(); say(next(FINALE_VOICE)) })
  r.on('progress', ({ count, goal }) => { sfx.hit(); buzz(20); if (count < goal) say(COUNT[count - 1] ?? '¡Más!', true) })
  r.on('passed', () => say('¡Muy bien! Seguimos bailando'))
  r.on('completed', () => { sfx.win(); buzz(60); say(next(CHEERS)) })
  r.on('star', ({ reason }) => { if (reason === 'energy') sfx.star() })
  r.on('finished', ({ stars }) => finish(stars))
  go('playing')
  musicWaitSince = performance.now()
  say('¡A bailar!')
  music.playFromStart()
  r.start()
}

function finish(stars: number): void {
  music.pause()
  $('won').textContent = String(stars)
  go('end')
  sfx.win()
  say(`¡Lo has hecho genial! Tienes ${stars} ${stars === 1 ? 'estrella' : 'estrellas'}. ¿Bailamos otra vez?`)
}

body.on('movement', (m) => { if (running()) round?.move(m) })
body.on('presence', ({ visible, hint }) => {
  personVisible = visible
  if (screen !== 'playing') return
  if (visible) say('¡Ahí estás! ¡A bailar!')
  else { currentHint = hint ?? 'nobody'; remindAt = performance.now() }
})

let energy = 0
let currentHint: FrameHint = 'nobody'
/** Cuándo toca repetir en voz alta cómo volver. */
let remindAt = 0
body.on('frame', (f) => { energy = f.energy })

/** El juego solo avanza si la canción suena, se ve a alguien y la página está delante. */
const running = () => screen === 'playing' && personVisible && !paused && music.state === 'playing' && !document.hidden

let last = performance.now()
requestAnimationFrame(function loop(t) {
  const dt = Math.min(Math.max(0, t - last), 250) / 1000
  last = t
  if (screen === 'playing') {
    if (running()) round?.update(dt, energy)
    if (music.state === 'playing') musicWaitSince = t
    if (!personVisible && t >= remindAt) { remindAt = t + 7000; sayHint(currentHint) }
    show('toPlayer', !paused)
    $('musicText').textContent = paused ? 'Pausa' : 'Esperando a la música'
    show('music', screen === 'playing' && (paused || t - musicWaitSince > 2500))
    const on = music.state === 'playing' && !paused
    if (on !== $('pause').classList.contains('on')) paintPause(on)
  }
  requestAnimationFrame(loop)
})

music.on('state', (s) => { if (s === 'ended' && screen === 'playing') round?.finish() })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (screen === 'playing') music.pause(); hush() } else if (screen !== 'list') void keepAwake()
})

/* ---------- cuando algo va mal ---------- */

function problem(iconName: string, text: string, retry: () => void): void {
  hush()
  music.pause()
  $('problemIcon').setAttribute('href', `#i-${iconName}`)
  $('problemText').textContent = text
  $('problemRetry').onclick = retry
  go('problem')
  say('Pide ayuda a una persona adulta')
}

music.on('error', (kind) => {
  if (screen === 'list' || screen === 'end') return
  problem(kind === 'offline' ? 'wifi' : 'music', MUSIC_MESSAGES[kind], () => song && choose(song))
})
body.on('error', (kind) => {
  if (screen === 'calibrating' || screen === 'playing') problem('cam', CAMERA_MESSAGES[kind], prepare)
})

/* ---------- botones ---------- */

$('ready').onclick = () => void prepare()
$('again').onclick = () => void prepare()
$('restart').onclick = () => { hush(); music.pause(); void prepare() }

function paintPause(on: boolean): void {
  $('pause').classList.toggle('on', on)
  $('pause').setAttribute('aria-label', on ? 'Pausa' : 'Seguir')
  $('pauseIcon').setAttribute('href', on || screen !== 'playing' ? '#i-pause' : '#i-play')
}
function resume(): void { paused = false; musicWaitSince = performance.now(); music.resume() }
$('resume').onclick = resume
$('pause').onclick = () => { if (music.state === 'playing' && !paused) { paused = true; hush(); music.pause() } else resume() }
// Todo lo que se toca responde.
document.addEventListener('click', (e) => { if ((e.target as Element).closest('button,a')) buzz(12) })
for (const id of ['quit', 'other', 'problemBack']) $(id).onclick = backToList
$('adult').onclick = adults.open

renderList()
