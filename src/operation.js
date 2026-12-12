import { afterMovement, checkWait, startApproach, startDeparture, skipWait } from './platform.js'
import { speedCurve, trackSection } from './railway.js'
import { adjacentTrains, approachSpeed, nextForecast } from './tracking.js'
import { Walker } from './walk.js'
import { clamp, stateAt, stock } from './network.js'

export function vehicleSpec(line) {
  const [model, cars] = stock(line)
  const small = '1234567'.includes(line[0]) || line === 'GS'
  const long = /^R(46|68)/.test(model)
  const length = small ? 15.65 : long ? 22.86 : 18.35
  return { model, cars, width: small ? 2.64 : 3.04, length, total: cars * length, doors: small ? 3 : 4 }
}
export class Operation {
  constructor(session) {
    const { train, mode, at } = session
    this.train = train
    this.p = train.p
    this.mode = mode
    this.spec = vehicleSpec(this.p.line)
    this.clock = at
    this.sky = session.sky ?? 'local'
    this.traffic = session.traffic ?? []
    this.report = train.live ? train : null
    this.playback = session.explore != null || !train.live
    this.baseline = this.clock

    this.camera = mode === 'ride' ? 'Passenger' : 'Cab'
    const s = stateAt(train, at)
    this.d = s.d
    this.encounter()
    this.i = s.i
    this.speed = Math.min(24, s.speed, Math.sqrt(Math.max(0, 2 * this.remaining)))
    this.power = 0
    this.applied = 0
    this.accel = 0
    this.rate = 1
    this.assist = true
    this.announcements = true
    this.paused = false
    this.door = s.stopped ? 1 : 0
    this.open = s.stopped
    this.served = s.stopped
    this.dwell = s.stopped ? 6 : 0
    this.finished = false
    this.alert = ''
    this.alertTime = 0
    this.maxSpeed = 24.55
    this.hold = false
    this.walker = new Walker(this)
    if (session.explore != null) {
      this.reset(session.explore)
      this.walker.placeOutside(true)
      if (session.position && this.walker.platform.id === session.position.id) {
        const pos = session.position,
          w = this.walker
        w.z = clamp(pos.z, -w.platform.pad + 2.1, w.platform.rear - 2.1)
        w.x = w.platform.side * (w.platform.edge + clamp(pos.fromEdge, 0.33, w.platform.width - 0.38))
        w.face(pos.yaw, pos.pitch)
      }
      if (session.waitForTrain) this.lookForTrain(Math.max(0, train.times[this.i * 2] - at))
    }
    if (session.windowSeat && this.camera === 'Passenger') this.walker.windowSeat(session.windowSeat, 4.12)
  }
  // Wall-clock traffic and a player's run have different clocks. Keep
  // fresh predictions for ordinary playback, retaining a compatible
  // snapshot if time compression or a reset takes us away from real time.
  updateTraffic(trains, wall) {
    this.baseline = wall
    this.departures = { trains, wall }
    if (this.visit?.kind === 'waiting' && !this.paused && this.rate === 1) {
      const train = trains.find((t) => t.id === this.train.id && t.live)
      const idx = train?.p.stops.indexOf(this.p.stops[this.i])
      if (idx >= 0) {
        const remaining = train.times[idx * 2] - wall - this.visit.duration
        if (Number.isFinite(remaining)) this.visit.wait = Math.max(0, remaining)
      }
    }
    if (Math.abs(this.clock - wall) > 40) {
      this.report = null
      return
    }
    this.traffic = adjacentTrains(trains, this.p)
    this.report = trains.find((t) => t.live && t.id === this.train.id) ?? null
    if (this.following && this.open && this.dwell > 3.5 && !this.hold) {
      this.dwell = this.dwellForStop(7)
    }
  }
  get following() {
    return (
      this.mode === 'ride' &&
      !this.playback &&
      this.rate === 1 &&
      !this.hold &&
      Math.abs(this.clock - this.baseline) <= 70 &&
      nextForecast(this.report, this) != null
    )
  }
  dwellForStop(min) {
    if (!this.following) return 10
    return clamp(nextForecast(this.report, this).departure - this.clock - 1.96, min, 90)
  }
  // Project counter-direction traffic from the most recent snapshot onto the
  // adjacent track only where both stopping patterns share the same corridor.
  encounter() {
    this.opposing = null
    this.opposingService = null
    for (const train of this.traffic) {
      if (this.clock > train.times.at(-1)) continue
      const { i, d } = stateAt(train, this.clock)
      const p = train.p
      const a = this.p.stops.indexOf(p.stops[i - 1]),
        b = this.p.stops.indexOf(p.stops[i])
      if (a < 0 || b < 0 || a <= b) continue
      const distance = p.dist[i] - p.dist[i - 1]
      const shared = this.p.dist[a] - this.p.dist[b]
      if (Math.abs(distance - shared) > distance * 0.12) continue
      const at = this.p.dist[a] - ((d - p.dist[i - 1]) * shared) / distance
      if (at > this.d - this.spec.total - 30 && at < this.d + this.spec.total + 140) {
        this.opposing = at
        this.opposingService = p.line + '/' + p.direction
        break
      }
    }
  }
  get stationIndex() {
    return this.visit?.index ?? this.i
  }
  get away() {
    return this.visit?.kind === 'waiting' || this.visit?.kind === 'empty'
  }
  lookForTrain(seconds = 0) {
    return startApproach(this, seconds)
  }
  letGo() {
    return startDeparture(this)
  }
  skipWait() {
    skipWait(this)
  }
  get section() {
    return trackSection(this.p, this.d + this.spec.total * 0.5)
  }
  get remaining() {
    return this.p.dist[this.i] - this.d
  }
  get aligned() {
    return Math.abs(this.remaining) < 7.5 && this.speed < 0.06
  }
  get last() {
    return this.i === this.p.stops.length - 1
  }
  get braking() {
    return (this.speed * this.speed) / 2.1
  }
  message(text) {
    this.alert = text
    this.alertTime = 3
  }
  reset(index) {
    this.visit = null
    this.i = clamp(index, 0, this.p.stops.length - 1)
    this.d = this.p.dist[this.i]
    this.speed = this.power = this.applied = this.accel = 0
    this.open = this.served = true
    this.door = 1
    this.dwell = 9
    this.finished = this.paused = false
    this.playback = true
    this.clock = this.train.times[this.i * 2]
    this.encounter()
    this.alertTime = 0
    this.hold = false
    this.walker.placeInside()
  }
  switchMode() {
    if (this.visit) return
    this.walker.placeInside()
    this.hold = false
    this.mode = this.mode === 'drive' ? 'ride' : 'drive'
    this.camera = this.mode === 'drive' ? 'Cab' : 'Passenger'
    this.power = 0
    this.dwell = 9
  }
  doors() {
    if (this.mode !== 'drive' || this.paused) return
    if (!this.aligned) {
      this.message('Stop within 7 m of the platform marker')
      return
    }
    if (this.door > 0 && this.door < 1) return
    if (this.walker.blocksDoors) {
      this.message('Board the train and stand clear of the doors')
      return
    }
    this.hold = false
    this.open = !this.open
    this.power = 0
    if (this.open) this.served = true
  }
  notch(value) {
    if (this.mode !== 'drive' || this.paused) return
    if ((this.open || this.door > 0) && value > 0) {
      this.message('Close the doors before departing')
      return
    }
    this.power = clamp(value, -5, 5)
  }
  advance(elapsed) {
    if (this.paused || this.finished) return
    this.walker.update(elapsed)
    let dt = elapsed * this.rate
    this.clock += dt
    this.encounter()
    if (checkWait(this, dt)) {
      this.alertTime -= dt
      return
    }
    const previous = this.d
    while (dt > 0.000001) {
      const step = Math.min(dt, 1 / 60)
      this.step(step)
      dt -= step
    }
    afterMovement(this, previous)
  }
  step(dt) {
    if (this.finished) return
    this.alertTime -= dt
    const auto = this.mode === 'ride'
    if (this.served && auto && !this.hold && (!this.walker.blocksDoors || this.visit?.kind === 'departing')) {
      this.dwell -= dt
      if (this.dwell <= 0) this.open = false
    }
    this.door = clamp(this.door + (this.open ? 0.62 : -0.51) * dt, 0, 1)
    if (this.door > 0 || this.open) {
      this.speed = this.applied = this.accel = 0
      return
    }
    if (this.served) {
      if (this.last) {
        this.finished = true
        return
      }
      this.i++
      this.served = false
    }
    let throttle = this.power / 5
    if (auto || this.assist) {
      const following = auto && this.following
      let target = speedCurve(
        this.p,
        this.d + this.spec.total * 0.5,
        auto ? (following ? 22 : 18) : this.maxSpeed,
      )
      if (following) {
        const seconds = nextForecast(this.report, this).arrival - this.clock
        target = approachSpeed(this.remaining, this.speed, seconds, target)
      }
      const effort = clamp((target - this.speed) * 2.3 + 0.055, -0.92, 1)
      if (auto) throttle = effort
      else throttle = Math.min(throttle, effort)
    }
    const rem = this.remaining
    // A service braking curve. Assisted driving never accelerates for the player.
    if (auto || this.assist) {
      if (this.aligned && (rem < 0.7 || !auto)) {
        this.speed = this.applied = this.accel = this.power = 0
        if (auto) {
          this.dwell = this.dwellForStop(6)
          this.open = this.served = true
        }
        return
      }
      if (rem <= this.braking + this.speed * 0.18 + 0.4) {
        throttle = Math.min(throttle, -clamp(this.speed ** 2 / (2 * Math.max(0.05, rem)) / 1.33, 0.12, 1))
        if (!auto && this.power > 0) this.power = 0
      }
    }
    this.applied = throttle
    const force = throttle >= 0 ? (throttle * 1.1) / (1 + (this.speed / 19) ** 3) : 1.33 * throttle
    this.accel = force - 0.016 - this.speed ** 2 * 0.00013
    this.speed = clamp(this.speed + this.accel * dt, 0, this.maxSpeed)
    this.d += this.speed * dt
    if (this.remaining < -7.5) {
      if (this.last) {
        this.reset(this.i)
        this.message('Repositioned at terminal')
      } else {
        this.message('Missed stop')
        this.i++
      }
    }
  }
}
