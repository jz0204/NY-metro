import { stationGain } from './platform.js'
import { PublicAddress } from './pa.js'
import { clamp } from './network.js'
import { asset } from './assets.js'
import { traction, ears, impacts } from './acoustics.js'
import cues from './foley.json' with { type: 'json' }

let library
async function loadFoley(c) {
  if (!library)
    library = fetch(asset('/transit.wav'))
      .then((r) => {
        if (!r.ok) throw Error('Mechanical sounds unavailable')
        return r.arrayBuffer()
      })
      .catch((err) => {
        library = undefined
        throw err
      })
  return c.decodeAudioData((await library).slice(0))
}

// Early reflections from concrete columns and the tunnel walls, followed by
// a diffuse stereo tail. High frequencies die out first. The mix follows the
// listener through the doors and out onto open-air platforms.
function space(c, source, output) {
  const ir = c.createBuffer(2, Math.ceil(0.89 * c.sampleRate), c.sampleRate)
  for (let side = 0; side < 2; side++) {
    const data = ir.getChannelData(side)
    let lo = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / c.sampleRate
      if (t < 0.026) continue
      const n = Math.random() * 2 - 1
      lo += 0.34 * (n - lo)
      data[i] = (lo + 0.56 * n * Math.exp(-t * 9)) * Math.exp(-t * 7.4) * 0.0102
    }
    ;[0.016, 0.031, 0.063, 0.079, 0.112, 0.168].forEach((v, i) => {
      const t = v + (i % 2 === side ? 0.0058 : -0.0021)
      data[Math.floor(t * c.sampleRate)] = [0.34, -0.218, 0.185, 0.18, -0.118, 0.074][i]
    })
  }
  const conv = c.createConvolver(),
    wet = c.createGain()
  conv.normalize = false
  conv.buffer = ir
  wet.gain.value = 0.1
  source.connect(conv).connect(wet).connect(output)
  return wet.gain
}

export class TrainSound {
  start(volume, context) {
    if (this.ctx) {
      this.setPlaying(true)
      this.setVolume(volume)
      return
    }
    const c = (this.ctx = context ?? new AudioContext())
    this.bus = c.createGain()
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.ratio.value = 4.5
    limiter.knee.value = 10
    limiter.attack.value = 0.004
    limiter.release.value = 0.19
    this.bus.connect(limiter).connect(c.destination)
    this.bus.gain.value = volume
    this.soundscape = c.createGain()
    this.soundscape.connect(this.bus)
    this.reverb = space(c, this.soundscape, this.bus)
    this.vehicle = c.createBiquadFilter()
    this.vehicle.type = 'lowpass'
    this.vehicle.frequency.value = 5100
    this.vehicle.Q.value = -3
    this.duck = c.createGain()
    this.vehicle.connect(this.duck).connect(this.soundscape)
    this.pa = new PublicAddress(c, this.soundscape)
    const noise = (this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.motors = ['triangle', 'sine', 'sine', 'sine', 'sine', 'sine', 'sine', 'sine'].map((shape) =>
      this.layer(60, 0, shape),
    )
    this.trackbed = this.layer(128, 0.52, '', -0.36)
    this.chassis = this.layer(221, 3.9, '', 0.33)
    this.airflow = this.layer(985, 0.62, '', -0.58)
    this.rumble = this.layer(100, 0.8)
    this.wheels = this.layer(730, 1.2, '', 0.41)
    this.air = this.layer(2900, 0.55, '', 0.18)
    this.fan = this.layer(180, 0.7, '', 0.42, this.soundscape)
    this.ambient = this.layer(320, 0.49, '', -0.59, this.soundscape)
    this.mains = this.layer(60, 0, 'sine', -0.24, this.soundscape)
    this.passing = this.layer(330, 0.75, '', -0.8)
    this.rush = this.layer(890, 1.12, '', -0.64)
    this.squeal = this.layer(2300, 18)
    this.flange = this.layer(1100, 36)
    this.brake = this.layer(750, 0, 'sine', 0.18)
    this.passingDoors = new Map()
    this.stepCount = 0
    this.hornAt = -1
    this.ready = loadFoley(c)
      .then((data) => {
        if (c === this.ctx) this.samples = data
      })
      .catch(() => {}) // Continuous synthesis and the fallback bell work offline, too.
  }
  layer(freq, q, shape = '', pan = 0, target = this.vehicle) {
    const c = this.ctx,
      g = c.createGain()
    g.gain.value = 0
    let tone
    if (shape) {
      tone = c.createOscillator()
      tone.type = shape
      tone.connect(g)
      tone.start()
    } else {
      const n = c.createBufferSource()
      tone = c.createBiquadFilter()
      n.buffer = this.noise
      n.loop = true
      tone.type = 'bandpass'
      tone.Q.value = q
      n.connect(tone).connect(g)
      n.start(0, Math.random() * 3.92)
    }
    tone.frequency.value = freq
    if (pan) {
      const node = c.createStereoPanner()
      node.pan.value = pan
      g.connect(node).connect(target)
      return [tone.frequency, g.gain, node.pan]
    }
    g.connect(target)
    return [tone.frequency, g.gain]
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
  play(name, level, pan = 0, rate = 1, delay = 0, output = this.vehicle) {
    const c = this.ctx
    if (!c || !this.samples || c.state === 'closed' || level < 0.001) return false
    const src = c.createBufferSource(),
      gain = c.createGain()
    const [offset, duration] = cues[name]
    src.buffer = this.samples
    src.playbackRate.value = rate
    gain.gain.value = level
    src.connect(gain)
    if (pan) {
      const position = c.createStereoPanner()
      position.pan.value = clamp(pan, -1, 1)
      gain.connect(position).connect(output)
    } else gain.connect(output)
    src.start(c.currentTime + delay, offset, duration)
    return true
  }
  bell(frequency, peak, delay, seconds) {
    const c = this.ctx,
      n = c.createOscillator(),
      g = c.createGain(),
      at = c.currentTime + delay
    n.frequency.value = frequency
    n.connect(g).connect(this.soundscape)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.linearRampToValueAtTime(peak, at + 0.011)
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    n.start(at)
    n.stop(at + seconds + 0.03)
  }
  horn(s) {
    const c = this.ctx
    if (
      !c ||
      s.mode !== 'drive' ||
      s.camera !== 'Cab' ||
      s.paused ||
      s.finished ||
      c.currentTime - this.hornAt < 0.77
    )
      return false
    this.hornAt = c.currentTime
    if (!this.play('horn', 0.24, -0.16, s.spec.model.startsWith('R6') ? 0.94 : 1)) {
      for (const f of [233, 293, 466, 586]) this.bell(f, 0.085, 0, 1.15)
    }
    return true
  }
  update(s, head = 0) {
    if (!this.ctx) return
    const c = this.ctx
    this.setPlaying(!s.paused && !s.finished)
    if (s.paused || s.finished) return
    const now = c.currentTime,
      w = s.walker,
      outside = w.outside
    const seat = ears(s, head),
      gain = stationGain(s)
    const speed = s.speed,
      t = traction(s.spec.model, speed, s.applied)
    const { roll, torque, brake, ac, carrier, gear, field, shaft } = t
    const relative = w.z < 0 ? 1 : w.z > s.spec.total ? -1 : 0
    const doppler = outside ? 343 / (343 - speed * relative) : 1
    const cab = s.camera === 'Cab'
    this.pa.update(s, gain)
    const speaking = this.pa.speaking
    this.duck.gain.setTargetAtTime(speaking ? 0.61 : 1, now, speaking ? 0.065 : 0.26)
    this.reverb.setTargetAtTime(seat.reverb, now, 0.21)
    this.vehicle.frequency.setTargetAtTime(seat.filter, now, 0.092)
    if (this.stepCount !== w.steps) {
      const surface = w.area === 'stairs' && w.localZ < w.hall.end ? 'step' : outside ? 'tile' : 'car'
      const variation = 0.92 + 0.16 * Math.random()
      const strength = clamp(0.12 + Math.hypot(w.vx, w.vz) * 0.025 - w.bend * 0.046, 0.072, 0.249)
      this.play(surface + (w.steps % 3), strength, w.steps % 2 ? 0.18 : -0.18, variation, 0, this.soundscape)
      this.stepCount = w.steps
    }
    if (this.power !== undefined && this.power !== s.power && s.mode === 'drive' && cab)
      this.play('click', 0.16, 0.44, 0.94 + 0.1 * Math.random(), 0, this.soundscape)
    this.power = s.power
    if (this.switchClick !== s.switchClick && this.switchClick !== undefined && cab)
      this.play('click', 0.116, -0.1, 1.33, 0, this.soundscape)
    this.switchClick = s.switchClick
    const contact = ac ? +(s.applied > 0.13) : Math.round(s.applied * 4)
    if (this.contact !== undefined && this.contact !== contact && (speed > 0.12 || s.applied > 0.22)) {
      this.play('relay', gain * (ac ? 0.081 : 0.164), -0.43, 0.85 + 0.12 * Math.random())
    }
    this.contact = contact
    const update = (layer, hz, level, scale = gain, pitch = doppler, lag = 0.079) => {
      layer[0].setTargetAtTime(clamp(hz * pitch, 20, 12700), now, lag)
      layer[1].setTargetAtTime(level * scale, now, lag)
    }
    const nearest = s.contacts[0]
    const facing = nearest ? nearest.at - seat.eye : Infinity
    const proximity = 1 / (1 + Math.max(0, Math.abs(facing) - (s.opposingSpec ?? s.spec).total * 0.5) / 14)
    const fast = Math.min(1, (s.opposingSpeed ?? 12) / 16)
    const passingPan = seat.pan(nearest?.lane ?? -4.4, seat.z - clamp(facing, -7, 7))
    const old = this.passingDoors
    this.passingDoors = new Map()
    for (const other of s.contacts) {
      const before = old.get(other.train.id)
      this.passingDoors.set(other.train.id, other.door)
      if (before === undefined || other.door === before) continue
      const offset = other.at - seat.eye
      const angle = seat.pan(other.lane, seat.z - clamp(offset, -4.6, 4.6))
      const dist = Math.hypot(
        Math.abs(other.lane - seat.x),
        Math.max(0, Math.abs(offset) - other.spec.total * 0.5),
      )
      const level = clamp(5.6 / (dist + 1.7), 0, 1) * (outside ? 0.84 : 0.29)
      if (before === 1) this.play('chime', level * 0.126, angle, 0.995)
      if (before === 1 || before === 0)
        this.play(
          /^R(46|62|68)/.test(other.spec.model) ? 'pneumatic' : 'servo',
          level * 0.192,
          angle,
          s.rate,
          0.14 / s.rate,
        )
      if (other.door === 0 || other.door === 1) this.play(other.door ? 'stop' : 'latch', level * 0.245, angle)
    }
    this.passing[2].setTargetAtTime(passingPan, now, 0.082)
    this.rush[2].setTargetAtTime(passingPan, now, 0.084)
    const approaching = facing > 0 === (nearest?.reverse ?? true)
    const close = proximity * clamp(11 / (Math.abs((nearest?.lane ?? 0) - seat.x) + 4), 0.22, 1)
    update(this.passing, approaching ? 308 : 234, close * (0.045 + fast * 0.28), 1, 1)
    update(this.rush, approaching ? 1142 : 843, close * 0.14 * fast, 1, 1)
    const drift = 1 + Math.sin(now * 0.37) * 0.072 + Math.cos(now * 0.69) * 0.025
    update(this.fan, outside ? 316 : 162, (outside ? 0.077 : s.fan ? 0.11 : 0.014) * drift, 1, 1)
    update(this.ambient, seat.sky ? 488 : 335, seat.sky ? 0.048 : 0.031, 1, 1)
    update(this.mains, 59.96 + Math.sin(now * 0.52) * 0.095, seat.sky ? 0.004 : 0.011, 1, 1)
    update(this.trackbed, 142 + speed * 7, 0.24 * roll * (outside ? 1.21 : 0.83))
    update(this.chassis, 221 + Math.sin(s.d * 0.185) * 22, 0.207 * roll)
    update(this.airflow, 842 + speed * 18, 0.077 * roll + 0.016)
    update(this.rumble, 57 + speed * 2.3, (seat.sky ? 0.55 : 0.64) * roll)
    update(this.wheels, 425 + speed * 36, 0.136 * roll)
    const corner = clamp((Math.abs(seat.turn) - 0.0019) * 128, 0, 1) * Math.min(1, speed / 6.2)
    const scrape = brake * (1 - Math.min(1, speed / 14))
    const pulse = 0.77 + Math.sin(s.d * 0.61) * 0.122 + Math.sin(s.d * 1.39) * 0.1
    const pitch = 1664 + speed * 24 + Math.sin(now * 9) * 35
    update(this.squeal, pitch, 0.121 * brake + 0.122 * corner)
    update(this.flange, 1086 + 277 * Math.sin(s.d * 0.071), 0.162 * corner)
    update(this.brake, pitch * 0.502, pulse * (0.013 * scrape + 0.016 * corner))
    update(this.air, 2720, roll * 0.04 + brake * 0.038 + scrape * 0.048)
    const tractionLevel = torque * (cab ? 0.75 : 1)
    const loud = 0.56 * roll + tractionLevel,
      pwm = ac ? tractionLevel : 0
    update(this.motors[0], 49 + shaft * 1.37, 0.045 * loud)
    update(this.motors[1], field * (ac ? 2 : 1), 0.036 * loud * Math.min(speed / 3, 1))
    update(this.motors[2], gear, 0.022 * loud)
    update(this.motors[3], gear * 2.009, (ac ? 0.008 : 0.014) * loud)
    update(this.motors[4], carrier, 0.022 * pwm, gain, doppler, 0.047)
    update(this.motors[5], carrier + field * 2, 0.01 * pwm, gain, doppler, 0.047)
    update(this.motors[6], carrier - field * 2, 0.007 * pwm, gain, doppler, 0.047)
    update(this.motors[7], carrier / 2, 0.013 * pwm, gain, doppler, 0.047)
    if (roll > 0.03 && gain > 0.01) {
      const elapsed = clamp(now - (this.at ?? now), 0, 0.24)
      for (const hit of impacts(s.spec, this.d, s.d, seat.z, elapsed)) {
        const amplitude =
          ((0.076 + 0.12 * roll) * Math.min(1, speed / 3.7) * gain * hit.weight) / Math.sqrt(s.rate)
        this.play(
          'rail' + hit.variant,
          amplitude,
          seat.pan(0, hit.z) * 0.63,
          (0.91 + 0.165 * Math.random()) * doppler,
          hit.dt,
        )
      }
    }
    this.at = now
    this.d = s.d
    const doorPan = seat.pan(w.platform.side * s.spec.width * 0.5, cab ? 2.38 : w.nearestDoor)
    const fastRate = Math.min(s.rate, 2)
    const doorLevel = gain * (cab ? 0.67 : 1)
    if (
      this.open !== undefined &&
      this.open !== s.open &&
      (!s.visit || s.visit.kind === 'departing' || s.open)
    ) {
      if (
        !s.open &&
        !this.play('chime', 0.14 * doorLevel, doorPan * 0.47, ac ? 1 : 0.988, 0, this.soundscape)
      ) {
        this.bell(988, 0.095 * doorLevel, 0, 0.92)
        this.bell(784, 0.095 * doorLevel, 0.35, 0.92)
      }
      const slide = ac ? 'servo' : 'pneumatic'
      const rate = (s.open ? 1.028 : 0.966) * s.rate
      const delay = (s.open ? 0.026 : 0.248) / s.rate
      this.play(slide, doorLevel * 0.247, doorPan, rate, delay)
      this.play(slide, doorLevel * 0.096, 0.49 * doorPan, rate * 1.03, delay + 0.071 / s.rate)
    }
    if (
      (this.door > 0 && s.door === 0 && (!s.visit || s.visit.kind === 'departing')) ||
      (this.door < 1 && s.door === 1)
    ) {
      this.play(s.open ? 'stop' : 'latch', doorLevel * (s.open ? 0.313 : 0.414), doorPan, 1)
      this.play(s.open ? 'stop' : 'latch', doorLevel * 0.15, 0.45 * doorPan, 0.942, 0.068)
    }
    if (!s.away && this.speed > 0.15 && speed <= 0.15)
      this.play('release', gain * 0.217, -0.28, 0.97 * fastRate)
    this.door = s.door
    this.open = s.open
    this.speed = speed
  }
  stop() {
    this.pa?.cancel()
    this.ctx?.close()
    this.pa = this.samples = this.ready = undefined
    this.switchClick = this.power = this.at = this.d = this.contact = undefined
    this.transition = this.ctx = undefined
    this.open = this.door = this.speed = undefined
  }
}
export const audio = new TrainSound()
