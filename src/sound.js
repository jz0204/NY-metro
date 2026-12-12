import { stationGain } from './platform.js'
import { PublicAddress } from './pa.js'
import { vintage } from './network.js'
// Continuous Web Audio synthesis. All gains are ramped to avoid clicks.
class TrainSound {
  start(volume) {
    if (this.ctx) {
      this.setPlaying(true)
      this.setVolume(volume)
      return
    }
    const c = (this.ctx = new AudioContext())
    this.bus = c.createGain()
    const limiter = c.createDynamicsCompressor()
    this.bus.connect(limiter).connect(c.destination)
    this.bus.gain.value = volume
    const noise = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.motors = ['triangle', 'sine', 'sine', 'sine'].map((type) => {
      const osc = c.createOscillator(),
        g = c.createGain()
      g.gain.value = 0
      osc.type = type
      osc.connect(g).connect(this.bus)
      osc.start()
      return [osc, g.gain]
    })
    this.pa = new PublicAddress(c, this.bus)
    const delay = c.createDelay(0.5)
    delay.delayTime.value = 0.078
    const reverb = (this.reverb = c.createGain())
    reverb.gain.value = 0.17
    this.bus.connect(delay).connect(reverb).connect(limiter)
    this.trackbed = this.layer(128, 0.5)
    this.chassis = this.layer(221, 4)
    this.airflow = this.layer(985, 0.62)
    this.rumble = this.layer(100, 0.8)
    this.wheels = this.layer(730, 1.2)
    this.air = this.layer(2900, 0.55)
    this.fan = this.layer(180, 0.7)
    this.passing = this.layer(330, 0.75)
    this.squeal = this.layer(2300, 20)
    this.joint = 0
    this.stepCount = 0
    this.hum = ['sine', 'triangle', 'sine'].map((type) => {
      const osc = c.createOscillator(),
        g = c.createGain()
      osc.type = type
      g.gain.value = 0
      osc.connect(g).connect(this.bus)
      osc.start()
      return [osc, g.gain]
    })
  }
  layer(freq, q) {
    const c = this.ctx,
      n = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      g = c.createGain()
    n.buffer = this.noise
    n.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    g.gain.value = 0
    n.connect(filter).connect(g).connect(this.bus)
    n.start()
    return [filter, g.gain]
  }
  setPlaying(play) {
    const ctx = this.ctx
    if (this.transition || ctx.state !== (play ? 'suspended' : 'running')) return
    // Leaving the run can close Web Audio before an in-flight resume completes.
    this.transition = (play ? ctx.resume() : ctx.suspend())
      .catch((error) => {
        if (ctx === this.ctx && ctx.state !== 'closed') console.warn('Audio playback interrupted', error)
      })
      .finally(() => {
        if (ctx === this.ctx) this.transition = undefined
      })
  }
  setVolume(v) {
    if (this.ctx) this.bus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.04)
  }
  note(frequency, peak, time, duration, noise = false, pan = 0) {
    const c = this.ctx,
      g = c.createGain(),
      t = c.currentTime + time
    let n
    if (noise) {
      n = c.createBufferSource()
      n.buffer = this.noise
      const filter = c.createBiquadFilter()
      filter.frequency.value = frequency
      n.connect(filter).connect(g)
    } else {
      n = c.createOscillator()
      n.frequency.value = frequency
      n.connect(g)
    }
    if (pan && c.createStereoPanner) {
      const position = c.createStereoPanner()
      position.pan.value = pan
      g.connect(position).connect(this.bus)
    } else g.connect(this.bus)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    n.start(t)
    n.stop(t + duration + 0.05)
  }
  update(s) {
    if (!this.ctx) return
    const c = this.ctx
    this.setPlaying(!s.paused && !s.finished)
    if (s.paused || s.finished) return
    const gain = stationGain(s)
    const speed = s.speed,
      roll = Math.min(1, speed / 15)
    const load = Math.abs(s.applied) * Math.min(1, speed / 2)
    const brake = Math.max(0, -s.applied) * Math.min(1, speed / 2)
    const old = vintage(s.p.line),
      outside = s.walker.outside
    const inverter = /^R(188|142|143)/.test(s.spec.model)
    const tone = old ? 31 + speed * 5.9 : 27 + speed * (inverter ? 7.75 : 6.6)
    const phase = speed < 4 ? 390 + speed * 94 : speed < 11 ? 463 + (speed - 4) * 75 : 510 + (speed - 11) * 44
    this.pa.update(s)
    this.reverb.gain.setTargetAtTime(outside ? 0.236 : 0.092, c.currentTime, 0.24)
    if (this.stepCount !== s.walker.steps) {
      const floor = s.walker.outside ? 1 : 0.74
      const pan = s.walker.steps % 2 ? 0.16 : -0.16
      const variation = 0.88 + 0.24 * Math.random()
      this.note(228 * variation, 0.45 * floor, 0, 0.188, true, pan)
      this.note(91 * variation, 0.081 * floor, 0, 0.172, false, pan)
      this.note(1860 * variation, 0.09 * floor, 0.064, 0.144, true, pan)
      this.stepCount = s.walker.steps
    }
    if (this.power !== undefined && this.power !== s.power && s.mode === 'drive') {
      this.note(1273, 0.104, 0, 0.057, true, 0.4)
      this.note(310, 0.062, 0.022, 0.093, false, 0.46)
    }
    this.power = s.power
    const adjust = (layer, hz, val) => {
      layer[0].frequency.setTargetAtTime(hz, c.currentTime, 0.08)
      const distanceGain = layer === this.fan || layer === this.passing ? 1 : gain
      layer[1].setTargetAtTime(val * distanceGain, c.currentTime, 0.085)
    }
    const eye = s.d + s.spec.total * 0.5 - (s.camera === 'Passenger' ? s.walker.z : 0)
    const separation = s.opposing == null ? Infinity : s.opposing - eye
    const proximity = 1 / (1 + Math.max(0, Math.abs(separation) - s.spec.total * 0.5) / 16)
    adjust(this.passing, separation > 0 ? 418 : 308, proximity * 0.38)
    adjust(this.fan, outside ? 316 : 160, outside ? 0.085 : 0.102)
    adjust(this.trackbed, 157 + speed * 7, 0.28 * roll * (outside ? 1.23 : 0.79))
    adjust(this.chassis, 227 + Math.sin(s.d * 0.185) * 21, 0.23 * roll)
    adjust(this.airflow, 880 + speed * 15, 0.074 * roll + 0.028)
    adjust(this.hum[0], phase, load * (old ? 0.0 : 0.033) * (inverter ? 1 : 0.76))
    adjust(this.hum[1], phase * 0.5, load * (old ? 0.003 : 0.018))
    adjust(this.hum[2], 58 + Math.sin(c.currentTime) * 0.5, 0.014 + roll * 0.024)
    adjust(this.rumble, 66 + speed * 3, 0.6 * roll)
    adjust(this.wheels, 470 + speed * 32, 0.16 * roll)
    adjust(this.squeal, 1830 + Math.sin(c.currentTime * 9) * 35 + speed * 27, brake * 0.12)
    adjust(this.air, 2700, roll * 0.046 + brake * 0.036)
    ;[1, 2, 3, 6].forEach((n, i) =>
      adjust(this.motors[i], tone * n, [0.11, 0.041, 0.019, 0.009][i] * (load + 0.32 * roll)),
    )
    if (Math.floor(s.d / 12.2) !== this.joint && roll > 0.04) {
      this.joint = Math.floor(s.d / 12.2)
      for (const offset of [0, Math.min(0.19, 1.8 / speed)]) {
        this.note(740 + Math.random() * 96, 0.29 * roll * gain, offset, 0.113, true, -0.26)
        this.note(1460, 0.143 * roll * gain, offset + 0.06, 0.099, true, 0.26)
        this.note(95, 0.11 * roll * gain, offset, 0.11)
      }
    }
    if (
      this.open !== undefined &&
      this.open !== s.open &&
      (!s.visit || s.visit.kind === 'departing' || s.open)
    ) {
      if (!s.open) {
        for (const [f, t] of [
          [988, 0],
          [784, 0.36],
        ]) {
          this.note(f, 0.095, t, 0.78)
          this.note(f * 2, 0.014, t, 0.48)
        }
      }
      const pan = s.walker.platform.side * 0.58
      this.note(260, 0.062, 0.1, 1.56, false, pan)
      this.note(1250, 0.21, 0.24, 1.63, true, pan)
      this.note(3400, 0.174, 0.18, 1.69, true, pan)
      this.note(155, 0.045, 0.1, 1.8)
    }
    if (
      (this.door > 0 && s.door === 0 && (!s.visit || s.visit.kind === 'departing')) ||
      (this.door < 1 && s.door === 1)
    ) {
      this.note(1900, 0.21, 0, 0.14, true)
      this.note(80, 0.16, 0.045, 0.35)
    }
    if (!s.away && this.speed > 0.15 && speed <= 0.15) this.note(4200, 0.14, 0, 1.7, true)
    this.door = s.door
    this.open = s.open
    this.speed = speed
  }
  stop() {
    this.pa?.cancel()
    this.ctx?.close()
    this.pa = undefined
    this.power = undefined
    this.transition = this.ctx = undefined
    this.open = this.door = this.speed = undefined
  }
}
export const audio = new TrainSound()
