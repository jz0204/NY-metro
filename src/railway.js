// OSM directional track relations are matched to the MTA's stopping patterns
// by scripts/railway.py. Distances use the same projected units as the map.
const scale = 1.81

function before(points, x) {
  let l = 0,
    h = points.length
  while (l + 1 < h) {
    const i = (l + h) >> 1
    if (points[i][0] <= x) l = i
    else h = i
  }
  return l
}
function coordinate(line, d) {
  const i = Math.min(line.length - 2, before(line, d))
  const a = line[i],
    b = line[i + 1]
  const k = (d - a[0]) / (b[0] - a[0] || 1)
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
function route([path, platforms, profile, relation, guide = []], survey) {
  let d = 0
  const line = path.map(([x, y], i) => {
    if (i) d += Math.hypot(x - path[i - 1][0], y - path[i - 1][1]) * scale
    return [d, x, y]
  })
  // Apply only close, parallel survey matches to original vertices. Keep the
  // original chainage when locating stations and track feature transitions.
  const [segments = [], shifts = []] = survey?.corrections?.[relation] ?? []
  for (const [i, x, y] of shifts) {
    line[i][1] += x / 100
    line[i][2] += y / 100
  }
  return { line, platforms, profile, relation, guide, segments }
}

export function connectRailway(data, survey) {
  const network = survey.alignments.map((r) => route(r, data.survey))
  data.stationInfo = survey.info
  for (const p of data.patterns) {
    const matches = survey.patterns[p.shape]
    if (!matches || matches.length !== p.stops.length - 1 || matches.some((x) => !x)) continue
    const path = [],
      indices = [],
      unused = [],
      platforms = [],
      profile = [],
      guide = [],
      references = []
    let start = 0
    for (let j = 0; j < matches.length; j++) {
      const [id, from, to] = matches[j]
      const r = network[id]
      const a = r.platforms[from][0],
        b = r.platforms[to][0]
      const origin = coordinate(r.line, a)
      for (const [index, stop] of survey.unused?.[id] ?? []) {
        if (from < index && index < to) {
          const [at, ...platform] = r.platforms[index]
          unused.push({ stop, platform, d: start + at - a })
        }
      }
      // Smooth splices where overlapping service variants use adjacent
      // platform tracks. No jumps or artificial stops at a seam.
      const previous = path.at(-1) ?? origin
      const dx = previous[0] - origin[0],
        dy = previous[1] - origin[1]
      const add = (d, x, y) => {
        const k = Math.max(0, 1 - (d - a) / 125)
        const v = [x + dx * k, y + dy * k]
        const last = path.at(-1)
        if (!last || Math.hypot(v[0] - last[0], v[1] - last[1]) > 0.04) path.push(v)
      }
      if (j === 0) {
        path.push(origin)
        indices.push(0)
        platforms.push(r.platforms[from].slice(1))
      }
      for (let i = before(r.line, a) + 1; i < r.line.length && r.line[i][0] < b - 0.08; i++) add(...r.line[i])
      add(b, ...coordinate(r.line, b))
      indices.push(path.length - 1)
      platforms.push(r.platforms[to].slice(1))
      for (let i = before(r.profile, a); i < r.profile.length && r.profile[i][0] < b; i++) {
        const [d, sky, ...tracks] = r.profile[i]
        profile.push([start + Math.max(d - a, 0), !!sky, tracks])
      }
      for (let i = before(r.guide, a); i < r.guide.length && r.guide[i][0] < b; i++) {
        const [at, kind, name, track, limit, level] = r.guide[i]
        const previous = guide.at(-1)?.[1]
        if (
          previous &&
          previous.kind === kind &&
          previous.name === name &&
          previous.track === track &&
          previous.limit === limit &&
          previous.level === level
        )
          continue
        const d = start + Math.max(0, at - a)
        guide.push([d, { at: d, kind, name, track, limit, level }])
      }
      for (let i = before(r.segments, a); i < r.segments.length && r.segments[i][0] < b; i++) {
        const [pos, index] = r.segments[i]
        const track = index < 0 ? null : data.survey.tracks[index][0]
        if (track !== references.at(-1)?.[1]) references.push([start + Math.max(pos - a, 0), track])
      }
      start += b - a
    }
    p.indices = indices
    p.rail = { platforms, profile, guide, references, unused }
    p.path = path
  }
}

// Map positions are train centres. The simulation measures from the front cab.
export function platformAt(p, i, spec) {
  const [side = 1, width = 5.2, length = 0, id] = p.rail?.platforms[i] ?? []
  const edge = spec.width / 2 + 0.115
  const pad = Math.min(34, Math.max(12, (length - spec.total) * 0.5))
  const measured = corridorAt(p, p.dist[i])
  const section = p.rail?.crossSections?.[i]
  const island =
    section?.island ?? !!measured?.[2].some((x) => x * side > width + 1.8 && x * side < width + 5.25)
  const halls = p.rail?.halls?.[i]
  return {
    side,
    width,
    edge,
    island,
    id,
    pad,
    rear: pad + spec.total,
    length,
    marker: p.dist[i],
    halls,
    section,
  }
}
export function corridorAt(p, d) {
  const a = p.rail?.profile
  return a?.length ? a[before(a, d)] : undefined
}

// Distances are measured at the vehicle centre on the map. In the cab,
// sample half a consist ahead so a change in limit reaches the front first.
export function trackSection(p, d) {
  const list = p.rail?.guide
  return list?.length ? list[before(list, d)][1] : null
}

// Start reducing traction ahead of a lower speed section. Unmapped speed
// limits are left blank in the HUD and use the train's normal cruise speed.
export function speedCurve(p, d, cruise) {
  const list = p.rail?.guide
  if (!list?.length) return cruise
  const index = before(list, d)
  let v = cruise
  for (let i = index; i < list.length; i++) {
    const [at, section] = list[i]
    const gap = Math.max(0, at - d)
    if (gap > 440) break
    if (!section.limit) continue
    const target = section.limit * 0.44704
    v = Math.min(v, Math.sqrt(target * target + gap * 1.46))
  }
  return v
}

export function trackReference(p, d) {
  const records = p.rail?.references
  return records?.length ? records[before(records, d)][1] : null
}
