import { vehicleSpec } from './consist.js'
import { corridorAt, platformAt, trackSection } from './railway.js'
import { makeHall } from './walk.js'

// A trip contains only the stops where it calls. Locate non-stopping
// stations by comparing their measured cross sections to the travelled
// centreline. Do this only once for each pattern that is actually ridden.
const key = (x, y) => x + 65536 * y
const cell = 70
const m = 1.81
export function indexPassages(stations) {
  const grid = new Map()
  for (const [stop, platforms] of stations) {
    for (const face of platforms.values()) {
      const tile = key(Math.floor(face.x / cell), Math.floor(face.y / cell))
      if (!grid.has(tile)) grid.set(tile, [])
      grid.get(tile).push({ ...face, stop })
    }
  }
  const cache = new WeakMap()
  return (p) => {
    if (!p.rail) return []
    if (!cache.has(p)) cache.set(p, passages(grid, p))
    return cache.get(p)
  }
}

function candidates(grid, p) {
  const omitted = new Map()
  const calls = new Set(p.stops)
  const range = 17 / m
  for (let i = 1; i < p.path.length; i++) {
    const [x0, y0] = p.path[i - 1],
      [x1, y1] = p.path[i]
    const loX = Math.floor((Math.min(x0, x1) - range) / cell),
      hiX = Math.floor((Math.max(x0, x1) + range) / cell)
    const loY = Math.floor((Math.min(y0, y1) - range) / cell),
      hiY = Math.floor((Math.max(y0, y1) + range) / cell)
    const dx = x1 - x0,
      dy = y1 - y0,
      len2 = dx * dx + dy * dy
    if (len2 < 0.0001) continue
    const length = Math.sqrt(len2)
    for (let ix = loX; ix <= hiX; ix++)
      for (let iy = loY; iy <= hiY; iy++) {
        const bucket = grid.get(key(ix, iy))
        if (!bucket) continue
        for (const local of bucket) {
          if (calls.has(local.stop) || local.p === p) continue
          const x = local.x - x0,
            y = local.y - y0
          const t = (dx * x + dy * y) / len2
          if (t < -0.038 || t > 1.038) continue
          const parallel = (dx * local.dx + dy * local.dy) / length
          if (parallel < 0.958) continue
          const offset = (m * (dx * y - dy * x)) / length
          if (Math.abs(offset) > 16) continue
          // A segment on the inside of a curve can share an endpoint with
          // the next one. Keep the perpendicular closest to this platform.
          const error = Math.abs(offset) + (t < 0 ? -t : t > 1 ? t - 1 : 0) * length * m
          if ((omitted.get(local)?.error ?? Infinity) <= error) continue
          const d = p.meters[i - 1] + length * m * t
          omitted.set(local, { d, offset, error })
        }
      }
  }
  return omitted
}

function place(local, p, d, offset, spec) {
  const { p: route, index, stop } = local
  const at = route.dist[index]
  if (spec.width !== vehicleSpec(route.line).width) return
  const here = trackSection(p, d),
    there = trackSection(route, at)
  // Parallel lines at a different depth (notably Lexington Avenue)
  // cannot see each other's stations.
  if (here?.level !== there?.level) return
  const corridor = corridorAt(p, d)
  if (!corridor || corridor[1] !== corridorAt(route, at)?.[1]) return
  const original = platformAt(route, index, spec)
  const base = original.section
  if (!base) return
  let shift = 0
  if (Math.abs(offset) > 1.7) {
    const nearest = base.tracks.find((t) => Math.abs(t + offset) < 1.52)
    if (nearest == null || offset * original.side <= 0) return
    // Only accept a distant platform if the pass-through lane has the
    // same neighbour on its own side of the survey.
    if (!corridor[2].some((t) => Math.abs(t - offset) < 1.67)) return
    shift = -nearest
  }
  const by = shift * original.side
  const section = {
    far: base.far + by,
    outer: base.outer + by,
    island: base.island,
    tracks: [0, ...base.tracks]
      .map((t) => t + shift)
      .filter((t) => Math.abs(t) > 2.88)
      .sort((a, b) => a - b),
    faces: base.faces.map((f) => ({ ...f, lo: f.lo + by, hi: f.hi + by })),
    matched: { [route.line + '/' + route.direction]: shift },
  }
  for (const [key, lane] of Object.entries(base.matched)) section.matched[key] = lane + shift
  const platform = { ...original, marker: d, edge: original.edge + by, section }
  // Reject projecting the running line into a different platform face.
  if (section.faces.some((f) => f.lo < original.edge - 0.05 && f.hi > -original.edge + 0.05)) return
  platform.halls = original.halls?.map((q) => ({
    ...makeHall(platform, route.raised[index], q.start),
    exit: q.exit,
  }))
  return { stop, d, platform, route, shift }
}

function passages(grid, p) {
  const seen = new Map()
  const spec = vehicleSpec(p.line)
  const gap = spec.total + 60
  for (const [local, match] of candidates(grid, p)) {
    const { d, offset } = match
    if (d <= 0 || d >= p.dist.at(-1) || p.dist.some((v) => Math.abs(v - d) < gap)) continue
    const entry = place(local, p, d, offset, spec)
    if (!entry) continue
    entry.rank = match.error * 0.39 + (local.dir === p.direction ? 0 : 0.9) - 0.66 * Math.log1p(local.p.count)
    const prior = seen.get(local.stop)
    if (!prior || entry.rank < prior.rank) seen.set(local.stop, entry)
  }
  const selected = []
  for (const item of [...seen.values()].sort((a, b) => a.rank - b.rank)) {
    if (selected.every((other) => Math.abs(other.d - item.d) > gap)) selected.push(item)
  }
  return selected.sort((a, b) => a.d - b.d)
}

export function passingAt(stations, position) {
  if (!stations?.length) return
  let lo = 0,
    hi = stations.length
  while (lo < hi) {
    const i = (lo + hi) >> 1
    const { d, platform } = stations[i]
    if (position > d + platform.pad) lo = i + 1
    else if (position < d - platform.rear) hi = i
    else return stations[i]
  }
}
