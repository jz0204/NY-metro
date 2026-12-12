import { corridorAt, trackSection, trackReference } from './railway.js'

// Real-time stop calls sometimes describe a service not present in the base
// timetable, for example an F diverted over the Crosstown Line. Reuse the
// survey for each connecting section. Never draw a straight line through a
// gap, or assign passengers to an unknown stop.
function connection(data, line, dir, a, b) {
  let best = null
  for (const l of data.serves[a] ?? []) {
    if (!data.serves[b]?.has(l)) continue
    for (const p of data.byLine[l]) {
      const start = p.stops.indexOf(a),
        end = p.stops.indexOf(b)
      if (start < 0 || end <= start) continue
      const length = p.dist[end] - p.dist[start]
      if (length > 10800 || end - start > 16) continue
      const score =
        (end - start - 1) * 21 + (p.line !== line ? 7 : 0) + (p.direction !== dir ? 3 : 0) + length / 100000
      if (!best || best.score > score) best = { score, p, start, end }
    }
  }
  return best
}
function mark(route, p, i, time) {
  route.stops.push(p.stops[i])
  route.indices.push(route.path.length - 1)
  route.dist.push(route.meters.at(-1))
  route.raised.push(p.raised[i])
  route.rail?.platforms.push(p.rail.platforms[i])
  route.typical.push(time, time + 18)
}
function extend(out, p, i, j) {
  const start = p.indices[i],
    end = p.indices[j],
    distance = out.meters.at(-1)
  const offset = p.dist[i],
    length = p.dist[j] - offset
  const [ax, ay] = p.path[start],
    [x, y] = out.path.at(-1)
  if (Math.hypot(x - ax, y - ay) * 1.81 > 99) return false
  // Ease the splice over the first 135 m when services use opposite faces
  // of an island. Keep the new route distance continuous in projected metres.
  for (let k = start + 1; k <= end; k++) {
    const [u, v] = p.path[k]
    const w = Math.max(0, 1 - (p.meters[k] - offset) / 135)
    const q = [u + w * (x - ax), v + w * (y - ay)],
      last = out.path.at(-1)
    const d = Math.hypot(last[0] - q[0], last[1] - q[1]) * 1.81
    if (d <= 0.01) continue
    out.path.push(q)
    out.meters.push(out.meters.at(-1) + d)
  }
  if (out.rail) {
    const profile = out.rail.profile,
      guide = out.rail.guide
    const cross = corridorAt(p, offset)
    if (cross) profile.push([distance, cross[1], cross[2]])
    for (const [at, sky, adjacent] of p.rail.profile) {
      if (at > offset && at < offset + length) profile.push([distance + at - offset, sky, adjacent])
    }
    const first = trackSection(p, offset)
    if (first) guide.push([distance, { ...first, at: distance }])
    const refs = out.rail.references
    const track = trackReference(p, offset)
    if (track !== refs.at(-1)?.[1]) refs.push([distance, track])
    for (const [at, name] of p.rail.references ?? []) {
      if (at > offset && at < offset + length) refs.push([distance + at - offset, name])
    }
    for (const [at, section] of p.rail.guide) {
      if (at <= offset || at >= offset + length) continue
      const d = distance + at - offset
      guide.push([d, { ...section, at: d }])
    }
  }
  return true
}

export function byCalls(data, line, dir, station, forecasts, base, index, skipped) {
  const at = forecasts.findIndex((item) => item.station === station)
  const after = forecasts.slice(at + 1)
  const ids = [station, ...after.map((f) => f.station)]
  // A missing final stop often means a truncated prediction, not a changed
  // route. Only replace the schedule when the reports identify a diversion.
  if (base) {
    const rest = base.stops.slice(index)
    const variant = ids.some((id) => !rest.includes(id)) || skipped
    if (!variant || (at === -1 && !skipped)) return
  }
  if (ids.length < 2 || new Set(ids).size !== ids.length || ids.some((id) => !data.stops[id])) return
  const key = [line, dir, base?.shape ?? '', index ?? '', ...ids].join('/')
  const cache = (data.diversions ??= new Map())
  if (cache.has(key)) return cache.get(key)
  const legs = []
  for (let j = 1; j < ids.length; j++) {
    const leg = connection(data, line, dir, ids[j - 1], ids[j])
    if (!leg) return
    legs.push(leg)
  }
  let from = index ?? 0
  const origin = base ?? legs[0].p
  let start = 0
  if (!base) {
    const i = legs[0].start
    start = Math.max(0, i - 1)
    from = i - start
  }
  const p = {
    shape: 'live-' + line + '-' + dir,
    direction: dir,
    line,
    diverted: true,
    dest: data.stops[ids.at(-1)][0].replaceAll('-', '–'),
    stops: [],
    indices: [],
    path: [origin.path[origin.indices[start]]],
    meters: [0],
    dist: [],
    raised: [],
    typical: [],
    rail: origin.rail ? { platforms: [], profile: [], guide: [], references: [] } : null,
  }
  mark(p, origin, start, 0)
  let time = 0
  for (let i = start; i < start + from; i++) {
    if (!extend(p, origin, i, i + 1)) return
    time += origin.typical[(i + 1) * 2] - origin.typical[i * 2]
    mark(p, origin, i + 1, time)
  }
  for (const leg of legs) {
    const { p: next, start: i, end: j } = leg
    if (!extend(p, next, i, j)) return
    time += next.typical[j * 2] - next.typical[i * 2]
    mark(p, next, j, time)
  }
  // Bounded history lets consecutive feed polls share geometry.
  data.attachAccess?.(p)
  if (cache.size > 120) cache.delete(cache.keys().next().value)
  const value = { p, idx: from }
  cache.set(key, value)
  return value
}
