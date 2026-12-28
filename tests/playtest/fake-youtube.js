/* Reproductor simulado: anuncio inicial de 2 s (dice "sonando" sin avanzar) y un corte a mitad. */
window.YT = { Player: class {
  constructor(el, o) {
      if (typeof el === 'string') el = document.getElementById(el)
    this.o = o; this.s = 5; this.base = 0; this.at = 0; this.adUntil = 0
    el.outerHTML = '<div style="width:100%;height:100%;display:grid;place-items:center;background:#234;font:700 20px sans-serif">YouTube (simulado)</div>'
    window.__yt = this
    setTimeout(() => o.events.onReady(), 50)
  }
  getCurrentTime() { return this.s === 1 && performance.now() > this.adUntil ? this.base + (performance.now() - Math.max(this.at, this.adUntil)) / 1000 : this.base }
  getPlayerState() { if (this.s === 1 && this.getCurrentTime() >= this.getDuration()) { this.base = this.getDuration(); this.s = 0 } return this.s }
  getDuration() { return window.__songSeconds || 100 }
  playVideo() { if (this.s === 1) return; if (!this.played) { this.played = 1; this.adUntil = performance.now() + 2000 } this.at = performance.now(); this.s = 1 }
  pauseVideo() { this.base = this.getCurrentTime(); this.s = 2 }
  seekTo(t) { this.base = t; this.at = performance.now() }
  cueVideoById() { this.base = 0; this.s = 5; if (window.__ytError) this.o.events.onError({ data: window.__ytError }) }
  setVolume() {}
} }
window.onYouTubeIframeAPIReady()
