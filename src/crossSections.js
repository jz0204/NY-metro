import { point, clamp } from './network.js'
import { corridorAt, platformAt } from './railway.js'

// A service pattern knows only the platform on its own track. Bring the other
// directional patterns into that track's frame to locate the other faces.
// The perpendicular sign is independent of geographic north and south.
function position(p, i) {
  const d = p.dist[i]
  const [x, y] = point(p, d)
  const [a, b] = point(p, d - 13)
  const [c, e] = point(p, d + 13)
  const theta = Math.atan2(e - b, c - a)
  return { x, y, theta, dx: Math.cos(theta), dy: Math.sin(theta) }
}

export function platformIndex(data) {
  const stations = new Map()
  for (const p of data.patterns) {
    if (!p.rail) continue
    for (const [i, id] of p.stops.entries()) {
      const [side, width, , way] = p.rail.platforms[i] ?? []
      if (!way) continue
      if (!stations.has(id)) stations.set(id, new Map())
      const records = stations.get(id)
      const key = [p.line, p.direction, side, way].join('/')
      if (!records.has(key))
        records.set(key, {
          ...position(p, i),
          p,
          index: i,
          way,
          side,
          width,
          line: p.line,
          dir: p.direction,
          lanes: corridorAt(p, p.dist[i])?.[2] ?? [],
          level: data.survey.levels?.[way],
        })
    }
  }
  return stations
}

export function crossSection(stations, survey, p, i, spec) {
  const current = platformAt(p, i, spec)
  const { edge, width, side, id } = current
  const level = survey.levels?.[id]
  const { x, y, theta, dx, dy } = position(p, i)
  const candidates = stations.get(p.stops[i])
  const neighbors = []
  const tracks = [0],
    faces = [],
    matched = {}
  let island = current.island
  for (const other of candidates?.values() ?? []) {
    const parallel = Math.cos(theta - other.theta)
    if (Math.abs(parallel) < 0.93 || (level && other.level && level !== other.level)) continue
    const along = 1.81 * ((other.x - x) * dx + (other.y - y) * dy)
    const offset = 1.81 * ((other.y - y) * dx - (other.x - x) * dy) * side
    if (Math.abs(along) > 55 || Math.abs(offset) < 2.65 || Math.abs(offset) > 34) continue
    const facing = Math.sign(parallel) * other.side * side
    if (offset > 0 && offset < width + 1.8) continue
    if (other.way === id) {
      if (facing > 0 || offset < 0 || Math.abs(offset - width - 2 * edge) > 3) continue
      island = true
    }
    neighbors.push({ other, offset, facing })
  }
  const insert = (x) => {
    const near = tracks.find((t) => Math.abs(x - t) < 2.94)
    if (near != null) return near
    tracks.push(x)
    return x
  }
  if (island) insert(width + 2 * edge)
  for (const s of neighbors.sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset))) {
    s.t = insert(s.offset)
    matched[s.other.line + '/' + s.other.dir] = s.t * side
  }
  // Keep express bypass tracks at local stations, even when the other
  // direction does not stop here. Drop tracks on the far side of a wall.
  for (const track of corridorAt(p, p.dist[i])?.[2] ?? []) {
    const offset = track * side
    if (Math.abs(offset) > 16 || (offset > 0 && (!island || offset < width + 1.8))) continue
    if (
      neighbors.some(
        ({ t, other, facing }) =>
          (offset - t) * facing > edge - 0.05 && (offset - t) * facing < other.width + edge + 0.98,
      )
    )
      continue
    insert(offset)
  }
  // Sometimes one of two local tracks is mapped as a long way on the
  // adjoining ramp's layer. Use the return direction's measured sidings
  // where the two facing platform edges enclose the same open track bed.
  for (const { t, other, facing } of neighbors) {
    if (t > -6.2 || facing > 0 || other.line !== p.line || other.dir === p.direction) continue
    for (const lane of other.lanes) {
      const offset = t - lane * side
      if (offset < t + 3.04 || offset > -3.04) continue
      if (neighbors.some((n) => n.t > t + 0.1 && n.t < -0.1)) continue
      insert(offset)
    }
  }
  tracks.sort((a, b) => a - b)
  for (const { other, t, facing } of neighbors) {
    if (other.way === id || faces.some((v) => v.way === other.way)) continue
    const next = tracks
      .filter((u) => (u - t) * facing > 0)
      .sort((u, v) => Math.abs(u - t) - Math.abs(v - t))[0]
    const span = next == null ? Infinity : Math.abs(next - t) - 2 * edge
    if (span < 2.01) continue
    const full = span < other.width + 2.36
    const depth = full ? span : clamp(other.width, 2.7, 10.5)
    const a = t + edge * facing,
      b = a + depth * facing
    const lo = Math.min(a, b),
      hi = Math.max(a, b)
    if (hi > -edge + 0.03 && (lo < width + 3 * edge - 0.04 || !island)) continue
    if (faces.some((f) => f.lo < hi + 0.1 && f.hi > lo - 0.1)) continue
    faces.push({ lo, hi, way: other.way, left: full || facing > 0, right: full || facing < 0 })
  }
  // If the stop is at the edge of a complex, the wall meets the back of
  // the last side platform. A terminal track still needs train clearance.
  let far = tracks[0] - 2.72,
    outer = island ? Math.max(width + edge + 4.27, tracks.at(-1) + 2.73) : width + edge
  for (const f of faces) {
    far = Math.min(far, f.lo)
    outer = Math.max(outer, f.hi)
  }
  return {
    faces,
    island,
    far,
    outer,
    tracks: tracks
      .filter((t) => t !== 0)
      .map((t) => t * side)
      .sort((a, b) => a - b),
    matched,
  }
}
