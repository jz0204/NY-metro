import { asset } from './assets'

// One indexed download for the entire network. Only decode the clips the
// current route actually needs. A failed PA load leaves mechanical audio on.
let loaded
async function loadVoices() {
  const response = await fetch(asset('/announcements.bin'))
  if (!response.ok) throw Error('Audio pack unavailable')
  const buffer = await response.arrayBuffer()
  const length = new DataView(buffer).getUint32(0, true)
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  return { buffer, offset: length + 4, index }
}
export class PublicAddress {
  constructor(ctx, bus) {
    this.ctx = ctx
    this.cache = new Map()
    this.playing = []
    this.serial = 0
    this.last = ''
    this.bus = ctx.createGain()
    this.bus.gain.value = 0.74
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1350
    band.Q.value = 0.45
    const echo = ctx.createDelay(0.5)
    echo.delayTime.value = 0.088
    const wet = ctx.createGain()
    wet.gain.value = 0.21
    this.bus.connect(band).connect(bus)
    band.connect(echo).connect(wet).connect(bus)
    loaded ??= loadVoices().catch(() => {
      loaded = undefined
      return null
    })
    this.library = loaded
  }
  async clip(id) {
    const library = await this.library
    if (!library || !library.index[id] || this.ctx.state === 'closed') return
    if (!this.cache.has(id)) {
      const [start, n] = library.index[id]
      const i = start + library.offset
      this.cache.set(id, this.ctx.decodeAudioData(library.buffer.slice(i, i + n)))
    }
    return this.cache.get(id)
  }
  cancel() {
    this.serial++
    for (const part of this.playing) part.stop()
    this.playing.length = 0
  }
  async say(parts, delay = 0) {
    const ctx = this.ctx
    this.cancel()
    const code = this.serial
    try {
      const clips = await Promise.all(parts.map((p) => this.clip(p)))
      if (code !== this.serial || ctx.state === 'closed') return
      let at = ctx.currentTime + delay
      for (const clip of clips) {
        if (!clip) continue
        const source = ctx.createBufferSource()
        source.buffer = clip
        source.connect(this.bus)
        source.start(at)
        this.playing.push(source)
        at += clip.duration + 0.022
      }
    } catch {
      /* Unsupported audio codecs should never interrupt a train. */
    }
  }
  update(s) {
    if (!s.announcements || s.away || (s.visit?.kind === 'departing' && !s.open)) {
      if (this.playing.length) this.cancel()
      this.last = ''
      return
    }
    const station = s.p.stops[s.i]
    const route = s.p.line + '-' + s.p.stops.at(-1)
    const state = s.open
      ? s.mode === 'ride' &&
        s.dwell <= 3.05 &&
        !s.hold &&
        (!s.walker.blocksDoors || s.visit?.kind === 'departing')
        ? 'stand'
        : 'route'
      : s.served
        ? 'closing'
        : s.remaining < Math.max(21, s.speed * 6.5)
          ? 'arrival'
          : 'next'
    const key = state + station
    if (this.last === key) return
    this.last = key
    if (state === 'stand') this.say(['stand'])
    if (state === 'closing') this.cancel()
    if (state === 'route') this.say(s.last ? ['last'] : [route], 0.31)
    if (state === 'arrival') this.say(['here', station])
    if (state === 'next') this.say(['next', station], 0.73)
  }
}
