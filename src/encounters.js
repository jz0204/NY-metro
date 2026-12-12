import { clamp, family, point, stateAt } from './network.js'
import { corridorAt, trackSection } from './railway.js'
import { doorPositions } from './seating.js'
import { vehicleSpec } from './consist.js'

// Stop indices are stable across feed refreshes, while train objects are not.
// Keep a pairwise index of common stops in the order the visitor serves them.
const shared = new WeakMap()
function anchors(p, q) {
  let map = shared.get(p)
  if (!map) {
    map = new WeakMap()
    shared.set(p, map)
  }
  if (map.has(q)) return map.get(q)
  const indices = []
  if (q !== p && (p.line !== q.line || p.direction !== q.direction)) {
    for (let j = 0; j < q.stops.length; j++) {
      const i = p.stops.indexOf(q.stops[j])
      if (i >= 0) indices.push({ i, j, own: p.dist[i], other: q.dist[j] })
    }
  }
  map.set(q, indices)
  return indices
}

export function adjacentTrains(trains, p) {
  return trains.filter((t) => anchors(p, t.p).length > 0)
}

function tangent(p, d) {
  const [x, y] = point(p, d - 10),
    [a, b] = point(p, d + 10)
  return Math.atan2(b - y, a - x)
}

function project(p, q, d, common) {
  let low = -1,
    high = common.length
  while (low + 1 < high) {
    const m = (low + high) >> 1
    if (common[m].other <= d) low = m
    else high = m
  }
  const here = common[low],
    next = common[high]
  const close = !next || (here && d - here.other < next.other - d) ? here : next
  if (!close) return null
  const gap = d - close.other
  let at = close.own
  if (here && next && Math.abs(1 - Math.abs(next.own - here.own) / (next.other - here.other)) <= 0.14) {
    at = here.own + ((d - here.other) * (next.own - here.own)) / (next.other - here.other)
  } else if (Math.abs(gap) > 0.1) {
    if (Math.abs(gap) > 245) return null
    const agreement = Math.cos(tangent(p, at) - tangent(q, close.other))
    if (Math.abs(agreement) < 0.84) return null
    at += gap * Math.sign(agreement)
  }
  return { at, close }
}

function observe(s, train, eye) {
  const p = s.p,
    q = train.p,
    clock = s.clock
  if (train.id === s.train.id || clock > train.times.at(-1) || clock < train.times[0]) return
  const common = anchors(p, q)
  if (!common.length) return
  const state = stateAt(train, clock)
  const projection = project(p, q, state.d, common)
  if (!projection || Math.abs(projection.at - eye) > 396) return
  const { close } = projection
  let { at } = projection
  const key = q.line + '/' + q.direction
  const across = p.rail?.crossSections?.[close.i]
  const matched = across?.matched[key]
  const local = Math.abs(at - close.own) < 116
  const spec = vehicleSpec(q.line)
  const distance = state.d
  const theta = tangent(p, at)
  const alignment = Math.cos(theta - tangent(q, distance))
  const legacy = !p.rail || !q.rail
  const reverse = legacy ? q.direction !== p.direction : alignment < 0
  if (!legacy && Math.abs(alignment) < 0.89) return
  const [x, y] = point(p, at),
    [a, b] = point(q, distance)
  const along = 1.81 * ((a - x) * Math.cos(theta) + (b - y) * Math.sin(theta))
  const offset = 1.81 * ((b - y) * Math.cos(theta) - (a - x) * Math.sin(theta))
  if (!legacy && (Math.abs(along) > 67 || Math.abs(offset) > 35)) return
  // An island or opposite platform has a surveyed track for each service.
  // A stacked platform with no horizontal neighbour should stay out of sight.
  let lane
  if (local && matched != null) lane = matched
  else if (legacy && reverse && family(p.line) === family(q.line)) lane = -3.95
  else {
    const own = corridorAt(p, at),
      other = corridorAt(q, distance)
    if (own?.[1] !== other?.[1] || Math.abs(offset) < 2.64) return
    const tracks = local && across ? across.tracks : (own?.[2] ?? [])
    for (const x of tracks)
      if (Math.abs(x - offset) < Math.min(2.72, Math.abs((lane ?? Infinity) - offset))) lane = x
    if (lane == null) return
    if (local && across && across.matched[key] == null && state.stopped) return
  }
  if (!local && (trackSection(p, at)?.kind === 'tube' || trackSection(q, distance)?.kind === 'tube')) return
  // At a shared platform both train centres use the same stop marker. Blend
  // longitudinal discrepancies away before a consist reaches the platform.
  if (!legacy) at += along * clamp((Math.abs(at - close.own) - 115) / 110, 0, 1)
  const range = Math.abs(eye - at)
  if (range > spec.total * 0.5 + 224) return
  const door = state.stopped
    ? clamp(
        Math.min((clock - train.times[2 * state.i]) * 0.62, (train.times[2 * state.i + 1] - clock) * 0.51),
        0,
        1,
      )
    : 0
  const side = q.rail?.platforms[state.i]?.[0] ?? 1
  const score = Math.max(0, range - spec.total * 0.5) + Math.abs(lane) * 0.83 + 0.074 * range
  return {
    train,
    p: q,
    spec,
    service: key,
    distance,
    at,
    lane,
    side,
    reverse,
    door,
    score,
    speed: state.speed,
    stopped: state.stopped,
    index: state.i,
  }
}

// The two nearest visible neighbours have independent signs, doors, running
// gear and carriage transforms. Never stack a second train on an occupied lane.
export function encounters(s) {
  const z = s.camera === 'Passenger' && s.walker ? s.walker.z : 0.615
  const eye = s.d + s.spec.total * 0.5 - z
  const found = []
  for (const train of s.traffic) {
    const hit = observe(s, train, eye)
    if (!hit) continue
    const previous = s.contacts?.find((c) => c.train.id === train.id)
    if (previous) {
      hit.slot = previous.slot
      hit.score -= 3
    }
    found.push(hit)
  }
  found.sort((a, b) => a.score - b.score)
  const result = []
  for (const hit of found) {
    if (
      result.some(
        (o) =>
          Math.abs(o.lane - hit.lane) < 2.95 &&
          Math.abs(o.at - hit.at) < (hit.spec.total + o.spec.total) / 2 + 9,
      )
    )
      continue
    result.push(hit)
    if (result.length === 2) break
  }
  for (const c of result) if (!c.slot) c.slot = result.some((o) => o.slot === 1) ? 2 : 1
  return result
}

// Board from the far edge of an island. The mapped platform must be the
// same, even at stations where stacked tracks have the same stop ID.
export function islandBoarding(s, z = s.walker.z, reach = 4.3) {
  const w = s.walker
  if (w.area !== 'platform' || !s.contacts?.length) return null
  const pl = w.platform
  if (!pl.island || !pl.id || pl.side * w.x - pl.edge < Math.max(pl.width * 0.5, pl.width - 2.25)) return null
  if (pl.side * Math.sin(w.yaw) < 0.14) return null
  for (const c of s.contacts) {
    if (!c.stopped || c.door < 0.958 || c.index === c.p.stops.length - 1) continue
    if (c.p.stops[c.index] !== s.p.stops[s.stationIndex] || c.p.rail?.platforms[c.index]?.[3] !== pl.id)
      continue
    const sign = c.reverse ? -1 : 1
    if (
      c.side * sign !== -pl.side ||
      Math.abs(pl.side * c.lane - pl.width - pl.edge - c.spec.width * 0.5 - 0.115) > 0.65
    )
      continue
    const eye = s.d + s.spec.total * 0.5 - z
    const local = c.spec.total * 0.5 + sign * (c.at - eye)
    const car = clamp(Math.floor(local / c.spec.length), 0, c.spec.cars - 1)
    let door,
      best = reach
    for (const position of doorPositions(c.spec)) {
      const along = position + car * c.spec.length
      if (Math.abs(local - along) < best) {
        door = along
        best = Math.abs(local - along)
      }
    }
    if (door == null) continue
    return {
      train: c.train,
      clock: s.clock,
      station: c.p.stops[c.index],
      door,
      look: w.yaw + (c.reverse ? Math.PI : 0),
      pitch: w.pitch,
    }
  }
  return null
}
