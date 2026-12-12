import { point, clamp } from './network.js'
import { corridorAt } from './railway.js'

// Each marker is a bridge support surveyed in map coordinates. Locate the
// foot of the perpendicular on the selected track, not another service's
// mileage. A route can have multiple named spans and OSM way splits.
export function chainage(p, from, to, marker) {
  let best = Infinity
  let value = from
  for (let i = 0; i < p.meters.length - 1; i++) {
    if (p.meters[i + 1] < from || p.meters[i] > to) continue
    const [x, y] = p.path[i]
    const dx = p.path[i + 1][0] - x,
      dy = p.path[i + 1][1] - y
    const u = marker[0] - x,
      v = marker[1] - y
    const t = clamp((u * dx + v * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const r = (u - dx * t) ** 2 + (v - dy * t) ** 2
    if (r < best) {
      value = p.meters[i] + t * (p.meters[i + 1] - p.meters[i])
      best = r
    }
  }
  return value
}

const structures = {
  'Manhattan Bridge': ['manhattan', 44, 56.4],
  'Williamsburg Bridge': ['williamsburg', 43.6, 52.4],
  'Broadway Bridge': ['lift', 15.5, 51],
  'Manhattan Valley Viaduct': ['arch', 13.6, 0],
  'North Channel Swing Bridge': ['swing', 8, 6.5],
  'Beach Channel Drawbridge': ['swing', 8, 7.5],
}

export function bridgePlans(p, piers = {}) {
  const list = p.rail?.guide ?? []
  const crossings = []
  for (let i = 0; i < list.length; i++) {
    const [from, { kind, name }] = list[i]
    if (kind !== 'bridge' || !structures[name]) continue
    let j = i + 1
    while (j < list.length && list[j][1].name === name) j++
    const to = list[j]?.[0] ?? p.meters.at(-1)
    const [type, clearance, height] = structures[name]
    const suspension = type === 'manhattan' || type === 'williamsburg'
    const footings = (piers[name] ?? []).map((q) => chainage(p, from - 50, to + 50, q)).sort((a, b) => a - b)
    const a = footings[0] ?? from + (to - from) * 0.39
    const b = footings[1] ?? from + (to - from) * 0.63
    const lanes = corridorAt(p, (from + to) * 0.5)?.[2] ?? []
    const axis = (Math.min(0, ...lanes) + Math.max(0, ...lanes)) * 0.5
    const centre = type === 'manhattan' ? (axis > 0 ? 4.53 : -8.735) : axis
    crossings.push({ name, type, from, to, centre, a, b, clearance, height, suspension })
    i = j - 1
  }
  return crossings
}

export function cableHeight(bridge, d) {
  const { a, b, height, type } = bridge
  const run = (b - a) * 0.5
  const delta = Math.abs(d - (a + b) * 0.5)
  const w = type === 'williamsburg'
  const deck = w ? 12.02 : 9.314
  if (delta < run) return deck + (height - deck) * (delta / run) ** 2
  const across = w ? 249 : 228
  if (delta > across + run) return null
  const t = 1 - (delta - run) / across
  return 2.88 + (height - 2.88) * (0.66 * t + 0.34 * t * t)
}

// The 7 express, unlike the two Corona Yard leads, passes over the local
// tracks at 111 St. The central point is halfway between platform centroids.
export function flyover(p) {
  if (!['7', '7X'].includes(p.line)) return null
  const mid = [6922.76, 1773.47]
  const d = chainage(p, 0, p.meters.at(-1), mid)
  const [x, y] = point(p, d)
  if (Math.hypot(x - mid[0], y - mid[1]) > 13) return null
  return d
}
