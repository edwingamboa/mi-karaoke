import '../../shared/icons'
import { keepAwake } from '../../shared/wakelock'
import { Body, CameraError, type BodyStats, type Movement, type Point } from '../body'
import type { TrickKind } from '../body/types'
import { DETECTION as D } from '../body/config'
import { CAMERA_MESSAGES, HINT_MESSAGES } from '../messages'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const video = $<HTMLVideoElement>('cam')
const canvas = $<HTMLCanvasElement>('sk')
const g = canvas.getContext('2d')!
const body = new Body(video)

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]
const NAMES: Record<Movement, string> = { armsUp: 'Brazos', jump: 'Salto', squat: 'Agachar', spin: 'Giro', left: 'Izquierda', right: 'Derecha', wave: 'Olas', pump: 'Arriba y abajo' }
const counts: Record<Movement, number> = { armsUp: 0, jump: 0, squat: 0, spin: 0, left: 0, right: 0, wave: 0, pump: 0 }
let stats: BodyStats | null = null
let gameFps = 60
let calibrated = false

const state = (t: string) => { $('state').textContent = t }

function paintMoves(hit?: Movement) {
  $('moves').innerHTML = (Object.keys(NAMES) as Movement[]).map((m) => `<div class="${m === hit ? 'on' : ''}"><b>${counts[m]}</b>${NAMES[m]}</div>`).join('')
}
paintMoves()

function skeleton(points: Point[] | null, aspect: number, floor: number | null) {
  canvas.height = 480
  canvas.width = Math.round(480 * aspect)
  if (!points) return
  const xy = (p: Point) => [p.x * canvas.width, p.y * canvas.height] as const
  g.lineWidth = 5
  for (const [a, b] of BONES) {
    g.strokeStyle = Math.min(points[a].v, points[b].v) >= D.presence.minVisibility ? '#00f0ff' : '#ff2bd6'
    g.beginPath(); g.moveTo(...xy(points[a])); g.lineTo(...xy(points[b])); g.stroke()
  }
  g.fillStyle = '#fff'
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { g.beginPath(); g.arc(...xy(points[i]), 5, 0, 7); g.fill() }
  if (floor !== null) { g.strokeStyle = '#ffffff55'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, floor * canvas.height); g.lineTo(canvas.width, floor * canvas.height); g.stroke() }
}

/** Lo más que se movió a un lado hace poco: así da tiempo a leerlo. */
let peak = { v: 0, t: 0 }
const n = (v: number | null | undefined, d = 3) => (v == null ? '–' : v.toFixed(d).replace('.', ','))
body.on('frame', ({ frame, baseline, measures: m, energy }) => {
  skeleton(frame.points, frame.aspect, baseline?.ankleY ?? null)
  $('en').style.width = `${energy}%`
  if (m && (Math.abs(m.sideways) >= Math.abs(peak.v) || performance.now() - peak.t > 3000)) peak = { v: m.sideways, t: performance.now() }
  const rows: [string, string, string, string][] = [
    ['Detección', stats ? `${n(stats.detectionFps, 0)} /s` : '–', `mín. ${D.quality.minDetectionFps}`, stats && stats.detectionFps < D.quality.minDetectionFps ? 'bad' : ''],
    ['Pantalla', `${n(gameFps, 0)} fps`, `mín. ${D.quality.minRenderFps}`, gameFps < D.quality.minRenderFps ? 'bad' : ''],
    ['Por fotograma', stats ? `${n(stats.latencyMs, 0)} ms` : '–', stats?.delegate ?? '', ''],
    ['Cámara', stats ? `${stats.width}×${stats.height}` : '–', '', ''],
    ['Energía', n(energy, 0), '0–100', ''],
    ['Cadera sube', n(m?.hipRise), n(D.jump.hipRise), m && m.hipRise >= D.jump.hipRise ? 'hit' : ''],
    ['Tobillos suben', n(m?.ankleRise), n(D.jump.ankleRise), m && m.ankleRise >= D.jump.ankleRise ? 'hit' : ''],
    ['Velocidad cadera', n(m?.hipSpeed, 2), n(D.jump.minUpSpeed, 2), m && m.hipSpeed >= D.jump.minUpSpeed ? 'hit' : ''],
    ['Cadera baja', n(m && -m.hipRise), n(D.squat.hipDrop), m && -m.hipRise >= D.squat.hipDrop ? 'hit' : ''],
    ['Muñecas s/ nariz', n(m?.wristsAboveNose), n(D.armsUp.aboveNose), m && m.wristsAboveNose >= D.armsUp.aboveNose ? 'hit' : ''],
    ['Vuelta', `${n(m?.turned, 0)}°`, `${D.spin.degrees}°`, ''],
    ['A un lado (máx. 3 s)', `${n(Math.abs(peak.v))} ${peak.v > 0 ? '→' : '←'}`, n(D.side.distance), Math.abs(peak.v) >= D.side.distance ? 'hit' : ''],
  ]
  $('vals').innerHTML = rows.map(([a, b, c, k]) => `<tr class="${k}"><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')
})
body.on('stats', (s) => { stats = s; body.renderFps = gameFps })
body.on('calibration', ({ progress, hint }) => state(hint ? HINT_MESSAGES[hint] : `Calibrando… ${Math.round(progress * 100)} %`))
body.on('calibrated', () => { calibrated = true; state('Calibrado. ¡Muévete!') })
body.on('presence', ({ visible, hint }) => state(visible ? 'Te veo.' : HINT_MESSAGES[hint ?? 'nobody']))
body.on('movement', (m) => {
  counts[m]++
  paintMoves(m)
  const li = document.createElement('li')
  li.textContent = `${new Date().toLocaleTimeString('es')} · ${NAMES[m]}`
  $('log').prepend(li)
  while ($('log').children.length > 12) $('log').lastChild!.remove()
})
const TRICKS: Record<TrickKind, string> = { splash: 'caer de un salto', burst: 'subir tras agacharse', wings: 'cruzar y abrir los brazos', clap: 'palmada', statue: 'estatua' }
body.on('trick', ({ kind, power }) => {
  const li = document.createElement('li')
  li.textContent = `${new Date().toLocaleTimeString('es')} · Truco: ${TRICKS[kind]} (fuerza ${power.toFixed(2)})`
  $('log').prepend(li)
})
body.on('stalled', (on) => state(on ? 'La cámara o el detector se pararon: recuperando…' : 'Recuperado.'))
body.on('error', (e) => state(CAMERA_MESSAGES[e]))

$('go').onclick = async () => {
  state('Preparando cámara y detección…')
  try {
    await body.start()
    void keepAwake()
    calibrated = false
    body.calibrate()
    $('go').querySelector('span')!.textContent = 'Calibrar otra vez'
  } catch (e) { state(CAMERA_MESSAGES[e instanceof CameraError ? e.kind : 'busy']) }
}

let last = performance.now()
requestAnimationFrame(function loop(t) {
  if (t > last) gameFps += (1000 / (t - last) - gameFps) * 0.05
  last = t
  requestAnimationFrame(loop)
})
// Para las comprobaciones automáticas.
Object.assign(window, { __debug: { counts, get stats() { return stats }, get calibrated() { return calibrated } } })
