// Deterministic background passengers. These local characters do not
// represent individuals in the MTA feed and cannot change a service time.
import { clamp } from './network.js'
import { doorPositions, hasPairs, placesInCar } from './seating.js'
import { platformAt } from './railway.js'

const half = Math.PI / 2
const mix = (a, b, t) => a + (b - a) * t
const unit = (t) => clamp(t, 0, 1)
function blend(t) {
  t = unit(t)
  return t * t * (3 - 2 * t)
}
function turn(a, b, t) {
  const d = b - a
  return a + Math.atan2(Math.sin(d), Math.cos(d)) * t
}
function random(n) {
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296
}
function hash(value) {
  let seed = 0
  for (const c of value) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0
  return seed
}

export function seatingPlan(spec) {
  const doors = doorPositions(spec),
    w = spec.width * 0.5
  const rows = placesInCar(spec).filter((a) => !a.paired && a.x > 0 && a.z < doors.at(-1) - 0.918)
  return doors.slice(0, -1).map((z, i) => {
    const seats = rows.filter((s) => s.z > z + 0.956 && s.z < doors[i + 1] - 0.956)
    const end = Math.min(seats.length - 1, 1)
    const centre = seats[Math.floor(seats.length / 2)]
    return {
      front: seats[end].z,
      middle: centre.z,
      back: seats[seats.length - 1 - end].z,
      start: z,
      end: doors[i + 1],
      seat: w - 0.395,
      aisle: hasPairs(spec) ? 0.253 : 0.373,
    }
  })
}

function passenger(seed, x, z, yaw, inside, sit = 0, walk = 0, travel = 0) {
  return {
    seed: random(seed + 79),
    model: Math.floor(8 * random(seed)),
    x,
    z,
    yaw,
    inside,
    sit,
    walk,
    travel,
    y: inside ? 1.178 : 1.102,
  }
}

// Each bay supplies two real door centres, an aisle position and a seat.
// The boarding path stays perpendicular to the doorway, turns down the
// aisle, then reverses into the seat. An exit uses the path in reverse.
export function exchange(bay, origin, side, direction, at, seed) {
  const inward = -side * half
  const front = direction > 0
  const door = front ? bay.start : bay.end
  const chair = front ? bay.front : bay.back
  const aisle = bay.aisle
  const lane = front ? 0 : Math.PI
  const inCar = bay.seat + 0.395
  const through = (inCar + 1.077 - aisle) / 1.29
  const along = Math.abs(chair - door) / 1.34
  const total = through + along + 0.894
  const clock = clamp(at, 0, total)
  const t1 = unit(clock / through),
    t2 = unit((clock - through) / along)
  const sit = blend((clock - through - along) / 0.894)
  let x = mix(inCar + 1.077, aisle, t1)
  const z = origin + mix(door, chair, t2)
  let yaw = turn(inward, lane, blend((clock - through + 0.173) / 0.371))
  yaw = turn(yaw, inward, blend((clock - through - along + 0.304) / 0.612))
  x = mix(x, bay.seat, sit)
  const walk = blend(clock / 0.32) * (1 - blend((clock - through - along + 0.195) / 0.39))
  const a = passenger(
    seed,
    x * side,
    z,
    yaw,
    x < inCar + 0.057,
    sit,
    walk,
    t1 * through * 1.29 + t2 * along * 1.34,
  )
  a.y = mix(1.102, 1.178, blend((inCar + 0.223 - x) / 0.36))
  a.duration = total
  return a
}

function leave(bay, origin, side, dir, at, seed) {
  const duration = exchange(bay, origin, side, dir, 0, seed).duration
  const a = exchange(bay, origin, side, dir, duration - at, seed)
  // Rise facing the aisle, turn to walk to the door and only turn
  // outwards at the threshold. Avoid spinning through the seat back.
  const out = dir > 0 ? Math.PI : 0
  const through = (bay.seat + 1.472 - bay.aisle) / 1.29
  a.yaw = turn(-side * half, out, blend((at - 0.48) / 0.61))
  a.yaw = turn(a.yaw, side * half, blend((at - duration + through + 0.183) / 0.365))
  a.travel = duration * 1.32 - a.travel
  if (at > duration - 0.27) {
    const past = Math.max(0, at - duration)
    const dist = Math.min(past * 1.26, 11.3)
    a.yaw = turn(a.yaw, dir > 0 ? 0 : Math.PI, blend((at - duration + 0.27) / 0.519))
    a.z += dir * dist
    a.walk = Math.max(a.walk, blend((at - duration + 0.27) / 0.271) * (1 - blend((past - 8.6) / 0.4)))
    a.travel += dist
  }
  return a
}

function zone(pl, z) {
  const stairs = pl.halls?.find((h) => z > h.start - 0.5 && z < h.end + 0.5)
  return stairs ? Math.max(0.86, stairs.center - stairs.half - 0.39) : Math.min(pl.width - 0.62, 1.644)
}

export class Crowd {
  constructor(s, passages) {
    this.s = s
    this.seed = hash(s.train.id + '/' + s.p.shape)
    this.plan = seatingPlan(s.spec)
    this.sites = s.p.stops.map((stop, i) => ({ stop, platform: platformAt(s.p, i, s.spec), i }))
    this.sites.push(...passages)
  }
  // Only start crossing once there is a person-sized opening. A driver
  // can close early. Keep actors clear of a shrinking gap in that case.
  doors() {
    const s = this.s
    const i = s.stationIndex
    if (
      this.visitIndex !== i ||
      s.clock < this.lastClock - 0.04 ||
      s.visit?.kind === 'waiting' ||
      s.visit?.kind === 'arriving'
    ) {
      this.visitIndex = i
      this.began = undefined
    }
    if (s.aligned && s.open && s.door >= 0.917) {
      this.began ??= s.clock
    }
    this.lastClock = s.clock
    if (this.began == null) return -1
    const dt = Math.max(0, s.clock - this.began)
    return s.open || s.served === false ? dt : Math.max(dt, 6.3 * blend((1 - s.door) * 1.85))
  }
  // Return visible candidates in the same frame as the player's feet.
  // z is measured back from the moving front cab even for someone waiting.
  list(eye, mode, low) {
    const s = this.s
    const [px, , pz, yaw] = eye
    const light = mode === 'light' || (mode === 'auto' && low)
    const reach = low ? 39 : 85
    const n = low ? (light ? 13 : 20) : light ? 23 : 41
    const when = this.doors()
    if (mode === 'off' || (s.walker.area === 'stairs' && s.walker.localZ > s.walker.hall.end + 2)) return []
    const near = [],
      length = s.spec.length
    const watching = s.camera === 'Cab'
    const { sin, cos } = Math
    const xdir = sin(yaw),
      zdir = -cos(yaw)
    const player = s.walker
    const i = s.stationIndex
    const key = this.seed
    const add = (a) => {
      const dx = a.x - px,
        dz = a.z - pz
      a.range = Math.hypot(dx, dz)
      if (a.range > reach || a.range < (a.sit > 0.5 ? 0.53 : 0.636)) return
      if (a.inside && ((watching && a.z > 0) || s.away)) return
      if (watching && dz > 0.513) return
      if (dx * xdir + dz * zdir < -(low ? 1.22 : 3.1) && !(a.inside && !player.outside && a.range < 10))
        return
      if (a.inside && player.sitting && !player.outside && Math.abs(dx) < 0.51 && Math.abs(dz) < 0.692) return
      near.push(a)
    }
    const time = s.clock
    for (const site of this.sites) {
      const pl = site.platform
      const delta = s.d - pl.marker
      if (delta > pz + reach + pl.pad || delta < pz - reach - pl.rear) continue
      const id = hash(site.stop) + key
      const side = pl.side
      // Keep walking lanes on the platform side of the tactile strip and
      // clear of pillars, stair openings and the two edges of an island.
      const place = (seed, local, u, yaw, walk = 0, metres = 0, opposite = false) => {
        let x = side * (pl.edge + Math.min(u, zone(pl, local)))
        if (opposite) x = side * (pl.section.faces[0].hi - 1.057)
        let z = delta + local
        if (!opposite && player.outside && Math.abs(x - px) < 0.56 && Math.abs(z - pz) < 1.01) {
          const amount = blend(1 - Math.abs(z - pz) / 1.01)
          const target = px * side - pl.edge > 1.17 ? 0.731 : zone(pl, local)
          x = mix(x, side * (pl.edge + target), amount)
        }
        add(passenger(seed, x, z, yaw, false, 0, walk, metres))
      }
      const step = light ? 16 : 9
      for (let j = 0; j * step < pl.rear - 7; j++) {
        const seed = id + j * 177
        const z = j * step + 5.26 + 2.83 * random(seed)
        if (Math.abs(delta + z - pz) > reach) continue
        const other = pl.section?.faces[0]
        if (!light && other?.right && j % 2 === 1) place(seed + 530, z, 0, side * half + 0.272, 0, 0, true)
        if (!light || j % 2 === 0) place(seed, z, 1.437, -side * half + random(seed + 11) * 1.1 - 0.55)
        // On an island there is a second pedestrian lane beyond the
        // columns. Reserve clearance on the far side of each stairwell.
        if (pl.island && pl.width >= 4.61) {
          const far = z - 3.71
          const hall = pl.halls?.find((h) => far > h.start - 0.5 && far < h.end + 0.5)
          const u = Math.max(pl.width - 1.186, hall ? hall.center + hall.half + 0.4 : 3.484)
          if (u < pl.width - 0.61 && (!light || j % 2 === 0)) {
            add(
              passenger(
                seed + 492,
                side * (pl.edge + u),
                delta + far,
                side * (half + 0.83 * random(seed + 72) - 0.42),
                false,
              ),
            )
            if (!light && j % 3 === 0 && !hall && pl.width > 5.73)
              add(
                passenger(seed + 613, side * (pl.edge + u - 0.823), delta + far + 1.431, -0.32 * side, false),
              )
          }
        }
      }
      const span = pl.rear - 14
      const interval = light ? 47 : 31
      for (let j = 0; j * interval < span; j++) {
        const seed = id - j * 827 - 23
        const dir = j % 2 ? -1 : 1
        const moved = time * (1.068 + random(seed) * 0.294)
        const phase = (moved + j * interval) % (2 * span)
        const at = span - Math.abs(phase - span)
        const sign = phase > span ? -dir : dir
        const local = (dir > 0 ? at : span - at) + 3
        const facing =
          (dir > 0 ? 0 : Math.PI) +
          Math.PI * (blend((phase - span + 0.31) / 0.62) + blend((phase - 2 * span + 0.62) / 0.62))
        place(
          seed + 32,
          local,
          sign > 0 ? 0.903 : 1.268,
          facing,
          blend(Math.min(at, span - at) / 0.56),
          moved % 1.35,
        )
      }
    }
    const platform = this.sites[i].platform
    const side = platform.side
    const delta = s.d - platform.marker
    for (let car = 0; car < s.spec.cars; car++) {
      const origin = length * car
      const code = key + car * 1009
      const visible = Math.abs(origin + length * 0.5 - pz) < reach + length * 0.5 && !s.away && !watching
      if (visible && !player.outside && !s.spec.gangway && Math.abs(car - player.car) > 1) continue
      if (!visible && Math.abs(delta + origin + length * 0.5 - pz) > reach + length * 0.5) continue
      const places = this.plan
      const alt = car % 2 === 1
      const which = (i + car) % 2
      const current = which ? places.at(-1) : places[0]
      const previous = which ? places[0] : places.at(-1)
      if (visible) {
        for (let j = 0; j < places.length; j++) {
          const row = places[j]
          const facing = (j + car) % 2 ? -1 : 1
          // Through riders occupy the other end of the bank from the
          // seats involved in the door exchange.
          const z = origin + (j === 0 ? row.back : row.front)
          const room = Math.abs(row.back - row.front)
          const safe = side * (room < 0.655 ? -1 : 1)
          const sign = room < 0.655 ? safe : facing
          if (!light || j === places.length - 1 || j === 0)
            add(passenger(code + 487 + j, sign * row.seat, z, -sign * half, true, 1))
          if (!light && j > 0 && j < places.length - 1)
            add(passenger(code + 829 + j, -sign * row.seat, origin + row.middle, sign * half, true, 1))
        }
      }
      const skipped = light && alt
      if (skipped) continue
      const advance = when - 0.426 * random(code + 371)
      const arrival = s.p.stops.length > i + 1
      if (arrival) {
        const entry = exchange(current, origin, side, which ? -1 : 1, advance, code + i * 233)
        if (when < 0) entry.z += delta
        if (when < 0 || visible || !entry.inside) add(entry)
      }
      if (i > 0) {
        const seed = code + (i - 1) * 233
        const dir = which ? 1 : -1
        const from = this.sites[i - 1].platform.side
        const exit = leave(previous, origin, side, dir, advance - 0.092, seed)
        // A change of platform side can happen between stops. Start from
        // the seat used when boarding and cross the aisle near the doorway.
        if (from !== side) {
          const part = blend((advance - 0.186) / 1.31)
          exit.x *= part * 2 - 1
          exit.yaw = turn(-from * half, exit.yaw, part)
        }
        if (!exit.inside && s.visit?.kind === 'departing') exit.z += delta
        if (!exit.inside && s.away) exit.z += delta
        if (visible || !exit.inside) add(exit)
      }
    }
    near.sort((a, b) => a.range - b.range)
    const positions = []
    for (const a of near) {
      if (positions.some((b) => Math.abs(a.x - b.x) < 0.424 && Math.abs(a.z - b.z) < 0.524)) continue
      a.read = a.seed > 0.43 ? blend((a.sit - 0.687) * 3.2) : 0
      if (!a.inside && a.walk === 0 && a.seed < 0.31 && !a.duration) a.read = 1
      positions.push(a)
      if (positions.length === n) break
    }
    return positions
  }
}
