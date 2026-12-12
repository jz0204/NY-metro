import { islandBoarding } from './encounters.js'
import { openSpan } from './scene/architecture.js'
import { clamp } from './network.js'
import { platformAt } from './railway.js'

const PI = Math.PI
const step = (from, to, max) => from + clamp(to - from, -max, max)
import { doorPositions, placesInCar, nearestPlace, hasPairs, windowPlaces } from './seating.js'
export { doorPositions }

// Shared by the mesh builder and collision controller. Station-local z is
// measured back from the front stopping marker, u away from the platform edge.
export function makeHall(platform, elevated, target = 24) {
  const { marker, width } = platform
  const start = marker - 4 * Math.round((marker - target - 2) / 4) - 2
  const center = Math.min(width - 1.33, Math.max(2.51, width * 0.6))
  const half = 0.99
  return {
    start,
    center,
    half,
    end: start + 8,
    back: start + 19.8,
    height: elevated ? -5.58 : 4.28,
    steps: elevated ? 29 : 24,
    left: Math.max(0.38, center - 2.49),
    right: Math.min(width - 0.13, center + 2.49),
  }
}

// The midpoint of each landing's full usable interval determines which
// stairway owns the player. A change of owner can only occur on flat ground.
export function concourse(platform, elevated, z = 0) {
  const halls = platform.halls
  if (!halls?.length) return makeHall(platform, elevated)
  return halls.reduce((a, b) => (Math.abs(z - a.start - 9.9) <= Math.abs(z - b.start - 9.9) ? a : b))
}

export const hallSection = (hall, z) => z > hall.start && z < hall.back
export function floorAt(hall, z) {
  return hall.height * clamp((z - hall.start) / (hall.end - hall.start), 0, 1)
}

export class Walker {
  constructor(train) {
    this.train = train
    this.doors = doorPositions(train.spec)
    this.places = placesInCar(train.spec)
    this.windowSeats = windowPlaces(train.spec)
    this.crouch = false
    this.bend = 0
    this.mixed = hasPairs(train.spec)
    this.keys = new Set()
    this.stick = [0, 0]
    this.steps = 0
    this.stride = this.bob = this.lean = 0
    this.placeInside()
  }
  get platform() {
    const t = this.train
    return platformAt(t.p, t.stationIndex, t.spec)
  }
  get hall() {
    const t = this.train
    return concourse(this.platform, t.p.raised?.[t.stationIndex], this.localZ)
  }
  get localZ() {
    return this.z - this.train.d + this.platform.marker
  }
  get car() {
    const { length, cars } = this.train.spec
    return clamp(Math.floor(this.z / length), 0, cars - 1)
  }
  get nearestDoor() {
    const origin = this.train.spec.length * this.car
    return (
      origin +
      this.doors.reduce((a, b) => (Math.abs(a + origin - this.z) < Math.abs(b + origin - this.z) ? a : b))
    )
  }
  get canCross() {
    const s = this.train
    return !s.visit && s.aligned && s.open && s.door >= 0.96
  }
  get outside() {
    return this.area !== 'car'
  }
  get blocksDoors() {
    return (
      this.outside ||
      (this.train.camera === 'Passenger' && Math.abs(this.x) > this.train.spec.width / 2 - 0.32)
    )
  }
  get eyeHeight() {
    const height =
      this.area === 'car' ? 1.178 : 1.102 + (this.area === 'stairs' ? floorAt(this.hall, this.localZ) : 0)
    return height + (this.sitting ? 1.16 : 1.615 - this.bend * 0.505) + this.bob
  }
  get atExit() {
    return this.area === 'stairs' && this.localZ >= this.hall.back - 3
  }
  stop() {
    this.keys.clear()
    this.stick = [0, 0]
    this.vx = this.vz = 0
    this.bob = this.lean = 0
  }
  face(yaw, pitch = -0.08) {
    this.yaw = yaw
    this.pitch = pitch
  }
  look(x, y) {
    this.yaw += x
    this.pitch = clamp(this.pitch - y, -1.27, 1.22)
  }
  placeInside(car = 0) {
    this.stop()
    this.crouch = false
    this.bend = 0
    const spec = this.train.spec
    this.area = 'car'
    this.x = 0.31
    this.z = (car + 1) * spec.length - 1.42
    this.face(-0.053, -0.084)
    if (spec.gangway && car === 0) {
      this.z = spec.length - 3.18
      this.face(PI, -0.182)
    }
    this.sitting = false
  }
  placeOutside(front = false) {
    if (!this.canCross && !(front && this.outside && this.train.visit)) return false
    this.stop()
    const { side, edge } = this.platform
    const entry = front ? this.train.d - this.platform.marker - 5.35 : this.nearestDoor
    this.area = 'platform'
    this.x = side * (edge + (front ? 1.48 : 1.03))
    this.z = entry
    this.face(-side * (front ? 2.774 : 1.66), front ? -0.124 : -0.145)
    this.sitting = false
    if (!this.train.visit) this.train.hold = true
    this.train.camera = 'Passenger'
    return true
  }
  board() {
    if (!this.canCross) return false
    const door = this.nearestDoor
    this.placeInside(this.car)
    this.x = 0.375 * this.platform.side
    this.z = door
    this.face(
      -this.platform.side *
        (this.z % this.train.spec.length < this.train.spec.length * 0.5 ? Math.PI - 0.055 : 0.055),
      -0.081,
    )
    this.train.hold = false
    this.train.dwell = Math.max(this.train.dwell, 7)
    return true
  }
  placeNear(x, z) {
    return nearestPlace(this.places, x, z - this.car * this.train.spec.length)
  }
  // There is a bench in every fifth clear structural bay. Keep
  // the stopping position out of the seat coordinates: the train can leave
  // while the player remains behind. Platform z = marker - 4 * bay.
  benchNear(x = this.x, z = this.z) {
    if (this.area !== 'platform') return [null, Infinity]
    const s = this.train,
      p = this.platform
    const bay = 5 * Math.round(((s.d - z) / 4 - 3) / 5) + 3
    const local = p.marker - bay * 4
    if (bay < 0 || local < -p.pad + 1.91 || local > p.rear - 1.91) return [null, Infinity]
    const hall = concourse(p, s.p.raised?.[s.stationIndex], local)
    if (hallSection(hall, local)) return [null, Infinity]
    const base = s.d - bay * 4
    const offset = z - base
    const along = Math.sign(offset || 1) * (Math.abs(offset) < 0.577 ? 0.294 : 0.859)
    const place = {
      x: p.side * (p.edge + 2.738),
      bay,
      along,
      yaw: -p.side * (PI * 0.5 + 0.262 * Math.sign(along)),
    }
    return [place, Math.hypot(x - place.x, offset - along)]
  }
  get besideBench() {
    return this.area === 'platform' && (this.sitting || this.benchNear()[1] <= 3)
  }
  bench(target) {
    if (this.area !== 'platform') return false
    const p = this.platform
    if (this.sitting) {
      this.x = p.side * (p.edge + 1.473)
      this.sitting = false
      return true
    }
    const [nearest, range] = this.benchNear()
    const place = target ?? nearest
    if (!place || (!target && range > 3)) return false
    const z = this.train.d - 4 * place.bay + place.along
    const [at, gap] = this.benchNear(place.x, z)
    if (!at || gap > 0.02 || Math.hypot(this.x - place.x, this.z - z) > 4.812) return false
    this.stop()
    this.x = place.x
    this.z = z
    this.face(place.yaw, -0.043)
    this.bend = 0
    this.crouch = false
    this.sitting = true
    return true
  }
  seat(target) {
    if (this.outside) return this.bench(target)
    const side = this.x < 0 ? -1 : 1
    if (this.sitting) {
      this.x = side * (this.mixed ? 0.295 : 0.39)
      this.sitting = false
      return
    }
    this.stop()
    const place = target ?? this.placeNear(this.x, this.z)[0]
    if (!place) return
    this.x = place.x
    this.z = this.car * this.train.spec.length + place.z
    this.face(place.yaw, -0.047)
    this.sitting = true
  }
  windowSeat(side, at = this.z) {
    if (this.outside) return false
    const origin = this.car * this.train.spec.length
    const options = this.windowSeats.filter((seat) => Math.sign(seat.x) === side)
    const [seat] = nearestPlace(options, this.x, at - origin)
    if (!seat) return false
    this.stop()
    this.x = seat.x
    this.z = origin + seat.z
    this.face(seat.yaw, this.train.p.line === 'A' ? -0.134 : 0.026)
    this.sitting = true
    this.crouch = false
    this.bend = 0
    return true
  }
  // Try each axis independently to slide along seats, pillars and walls.
  // Use substeps so time acceleration and low frame rates cannot skip a wall.
  move(x, z) {
    const s = this.train,
      spec = s.spec
    const pl = this.platform,
      { edge, width, side } = pl
    const u = x * side - edge,
      w = spec.width / 2
    const zz = z - s.d + pl.marker
    const hall = this.hall
    const doorZ = Math.abs(this.nearestDoor - z)
    const inGate = doorZ <= 0.39 && this.canCross
    let area = this.area
    if (area === 'stairs') {
      if (zz < hall.start) area = 'platform'
      else if (zz > hall.back - 0.34) return
      else if (zz < hall.end + 0.28) {
        if (Math.abs(u - hall.center) > hall.half - 0.26) return
      } else {
        if (u < hall.left + 0.29 || u > hall.right - 0.29) return
        if (Math.abs(zz - (hall.back - 3.72)) < 0.72 && Math.abs(u - hall.center) > 0.315) return
      }
    } else if (area === 'car' && u >= -0.04) {
      if (!inGate) return
      area = 'platform'
      s.hold = true
    } else if (area === 'platform' && u < -0.04) {
      if (!inGate) return
      area = 'car'
      s.hold = false
      s.dwell = Math.max(s.dwell, 7)
    }
    if (area === 'car') {
      const local = z - this.car * spec.length
      if (spec.gangway) {
        if (z < 1.92 || z > spec.total - 0.56) return
        // The passage between two R211T bodies narrows past the seat ends.
        const gap = Math.abs(z - Math.round(z / spec.length) * spec.length)
        if (gap < 0.712 && Math.abs(x) > 0.542) return
      } else if (local < (this.car ? 0.61 : 1.92) || local > spec.length - 0.56) return
      if (Math.hypot(x, doorZ) < 0.22 && spec.doors <= 4) return
      const seat = doorZ > 0.448
      const crossRow =
        this.mixed && local > this.doors[0] && local < this.doors.at(-1) && doorZ > 0.468 && doorZ < 1.554
      const limit = w - (crossRow ? 1.182 : seat ? 0.824 : 0.36)
      if (x * side < -limit || (!inGate && x * side > limit)) return
    } else if (area === 'platform') {
      if (zz < -pl.pad + 1.84 || zz > pl.rear - 1.84) return
      if (u > width - 0.35) {
        if (!s.boarding) s.boarding = islandBoarding(s, z, 0.45)
        return
      }
      if (u < 0.225 && !inGate) return
      if (hallSection(hall, zz)) {
        if (Math.abs(u - hall.center) < hall.half + 0.25 && zz < hall.end + 0.22) {
          if (this.localZ <= hall.start + 0.001 && Math.abs(u - hall.center) <= hall.half - 0.26)
            area = 'stairs'
          else return
        }
      } else {
        const tile = Math.round((s.d - z) / 4),
          offset = Math.abs(s.d - z - tile * 4)
        if (!openSpan(s.p.stops[s.stationIndex]) && Math.abs(u - 2.12) < 0.44 && offset < 0.49) return
        if (Math.abs(u - 2.8) < 0.515 && offset < 1.42 && tile % 5 === 3) return
        if (Math.abs(u - 2.12) < 0.48 && offset < 0.52 && tile % 5 === 2 && Math.abs(zz) > 13) return
      }
    }
    this.area = area
    this.x = x
    this.z = z
  }
  update(dt) {
    if (this.train.camera !== 'Passenger' || this.train.paused || this.train.finished) return
    const held = (...codes) => +codes.some((k) => this.keys.has(k))
    this.yaw += 1.95 * (held('ArrowRight') - held('ArrowLeft')) * dt
    let forward = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - this.stick[1]
    let right = held('KeyD') - held('KeyA') + this.stick[0]
    this.bend = step(this.bend, +this.crouch, dt * 3.42)
    const running = !this.crouch && (held('ShiftLeft', 'ShiftRight') || Math.hypot(...this.stick) > 0.86)
    if (this.sitting && (forward || right)) this.seat()
    const speed = (running ? 4.75 : this.crouch ? 1.18 : 2.15) / Math.max(1, Math.hypot(forward, right))
    const dx = (Math.sin(this.yaw) * forward + Math.cos(this.yaw) * right) * speed
    const dz = (-Math.cos(this.yaw) * forward + Math.sin(this.yaw) * right) * speed
    const n = Math.ceil(dt * 100)
    let walked = 0
    for (let i = 0; i < n; i++) {
      const delta = dt / n
      this.vx = step(this.vx, dx, delta * 23)
      this.vz = step(this.vz, dz, delta * 23)
      const { x, z } = this
      if (this.vx) this.move(x + this.vx * delta, z)
      if (this.vz) this.move(this.x, z + this.vz * delta)
      walked += Math.hypot(x - this.x, z - this.z)
    }
    const rate = walked / Math.max(0.001, dt)
    this.stride += walked / (running ? 1.05 : 0.78)
    this.steps = Math.floor(this.stride)
    this.bob = step(this.bob, Math.sin(2 * PI * this.stride) * Math.min(0.028, 0.009 * rate), dt * 0.44)
    this.lean = Math.sin(PI * this.stride) * Math.min(0.009, 0.003 * rate)
  }
}
