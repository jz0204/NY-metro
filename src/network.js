import { byCalls } from './diversions.js'
import { connectRailway } from './railway.js'
import { asset } from './assets.js'
import { feeds } from './feeds.js'
export const order = '1 2 3 4 5 6 6X 7 7X A C E B D F FX M G J Z L N Q R W GS FS H SI'.split(' ')
export const filters = order.filter((l) => !['6X', '7X', 'FX', 'FS', 'H'].includes(l))
export const family = (l) => (['FS', 'H'].includes(l) ? 'GS' : l.replace('X', ''))
export const bullet = (l) => (family(l) === 'GS' ? 'S' : family(l))
export const colors = {
  1: '#f33c40',
  2: '#f33c40',
  3: '#f33c40',
  4: '#089b60',
  5: '#089b60',
  6: '#089b60',
  7: '#ae45cc',
  A: '#1665dd',
  C: '#1665dd',
  E: '#1665dd',
  B: '#ff701e',
  D: '#ff701e',
  F: '#ff701e',
  M: '#ff701e',
  G: '#87c83e',
  J: '#a46b3a',
  Z: '#a46b3a',
  L: '#9ba6b1',
  N: '#ffcd18',
  Q: '#ffcd18',
  R: '#ffcd18',
  W: '#ffcd18',
  GS: '#74808a',
  SI: '#1477c9',
}
export const color = (l) => colors[family(l)]
export const ink = (l) => ('NQRW'.includes(l) ? '#13171b' : 'white')
export const mph = 2.236936
export const fleet = {
  1: ['R62A', 10],
  2: ['R142', 10],
  3: ['R62', 10],
  4: ['R142A', 10],
  5: ['R142', 10],
  6: ['R62A', 10],
  7: ['R188', 11],
  A: ['R211A', 10],
  C: ['R179', 8],
  E: ['R160', 10],
  B: ['R68A', 8],
  D: ['R68', 8],
  F: ['R160', 10],
  M: ['R160', 8],
  G: ['R211T', 5],
  J: ['R179', 8],
  Z: ['R160', 8],
  L: ['R143', 8],
  N: ['R68', 8],
  Q: ['R46', 8],
  R: ['R160', 10],
  W: ['R68A', 8],
  GS: ['R62A', 6],
  FS: ['R68', 2],
  H: ['R179', 4],
  SI: ['R211S', 5],
}
export const stock = (l) => fleet[l.replace('X', '')]
export const vintage = (l) => /^R(62|68|46)/.test(stock(l)[0])
export const title = (s) => s.replaceAll('-', '–')
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
export const now = () => Date.now() / 1000
export async function unzip(url) {
  const r = await fetch(asset(url))
  if (!r.ok) throw Error('Could not load ' + url)
  const bytes = await r.arrayBuffer()
  if (new Uint8Array(bytes)[0] !== 31) return JSON.parse(new TextDecoder().decode(bytes))
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
export function prepare(data, railway) {
  if (railway) connectRailway(data, railway)
  data.byLine = {}
  data.serves = {}
  for (const l of order) data.byLine[l] = []
  for (const p of data.patterns) {
    data.byLine[p.line].push(p)
    p.path ??= data.shapes[p.shape]
    let length = 0
    p.meters = p.path.map(([x, y], i) => {
      if (i) length += Math.hypot(x - p.path[i - 1][0], y - p.path[i - 1][1]) * 1.81
      return length
    })
    p.dist = p.indices.map((i) => p.meters[i])
    p.raised = p.stops.map((id) => data.stops[id][3] === 'Elevated')
    p.dest = title(data.stops[p.stops.at(-1)][0])
    for (const id of p.stops) (data.serves[id] ??= new Set()).add(p.line)
  }
  for (const l of order) data.byLine[l].sort((a, b) => b.count - a.count)
  for (const rows of Object.values(data.schedule)) {
    for (const [start, i, k] of rows) data.patterns[i].typical ??= data.offsets[k]
  }
  return data
}

export function point(p, distance) {
  let lo = 0,
    hi = p.meters.length - 1
  while (lo + 1 < hi) {
    const m = (lo + hi) >> 1
    if (distance < p.meters[m]) hi = m
    else lo = m
  }
  const [x, y] = p.path[lo],
    dx = p.path[hi][0] - x,
    dy = p.path[hi][1] - y
  const t = (distance - p.meters[lo]) / (p.meters[hi] - p.meters[lo] || 1)
  return [x + dx * t, y + dy * t, Math.atan2(dy, dx)]
}
const nyDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'long',
})
export function localTime(t) {
  const parts = Object.fromEntries(nyDate.formatToParts(t * 1000).map((p) => [p.type, p.value]))
  return {
    date: parts.year + parts.month + parts.day,
    day: parts.weekday,
    second: parts.hour * 3600 + parts.minute * 60 + Number(parts.second),
  }
}
// Base timetables often have one timing point for both arrival and
// departure. Allow a short door cycle within the next running interval.
// Keep all arrival anchors and any explicit dwell in the published data.
export function timedStops(offsets, epoch) {
  const times = offsets.map((x) => x + epoch)
  for (let j = 0; j + 2 < times.length; j += 2) {
    if (times[j + 1] === times[j]) {
      times[j + 1] += clamp(Math.floor((times[j + 2] - times[j]) * 0.18), 0, 12)
    }
  }
  return times
}
export function schedules(data, t, lines = order) {
  const time = localTime(t),
    midnight = Math.floor(t) - time.second
  const list = []
  for (const shift of [-86400, 0]) {
    const { day, date } = localTime(midnight + shift + 43200)
    const service = data.exceptions[date] ?? (['Saturday', 'Sunday'].includes(day) ? day : 'Weekday')
    for (const [start, i, k] of data.schedule[service]) {
      const epoch = start + midnight + shift
      if (epoch > t) break
      const offsets = data.offsets[k],
        p = data.patterns[i]
      if (epoch + offsets.at(-1) < t || !lines.includes(p.line)) continue
      const id = String(Math.round(start / 0.6)).padStart(6, '0') + '_' + p.shape
      list.push({ id, p, times: timedStops(offsets, epoch), live: false })
    }
  }
  return list
}

// Resolve short NYCT trip IDs against the best matching stop pattern.
// Guard against trip updates for trains that haven't started service yet.
export function match(data, v, u, ts) {
  const line = v.line === 'SS' ? 'SI' : v.line
  if (!v.stop || !v.id || !data.byLine[line] || v.cancelled || u?.cancelled || v.report > ts + 60) return
  let station = v.stop.slice(0, -1)
  const dir = v.stop.at(-1)
  const forecasts = u?.times.filter((x) => !x.skipped) ?? []
  // A terminal report may be many minutes older than its TripUpdate.
  // Prefer the next forecast when the reported stop has already dropped out.
  if (v.report && v.report < ts - 180 && !forecasts.some((f) => f.station === station)) {
    const next = forecasts.find((f) => (f.departure || f.arrival) >= ts - 10 && data.stops[f.station])
    if (!next) return
    station = next.station
    v = { ...v, sequence: undefined, status: 2 }
  }
  const dest = forecasts.at(-1)?.station
  let p,
    idx,
    best = -1
  const shape = v.id.split('_').at(-1)
  for (const route of data.byLine[line]) {
    const i = route.stops.indexOf(station)
    if (i === -1 || route.direction !== dir) continue
    const score =
      (route.shape === shape ? 150 : 0) +
      (route.stops.at(-1) === dest ? 60 : 0) +
      (v.sequence === i + 1 ? 6 : 0) +
      forecasts.filter((s, j) => s.station === route.stops[i + j]).length
    if (score > best) {
      best = score
      p = route
      idx = i
    }
  }
  const diverted = byCalls(
    data,
    line,
    dir,
    station,
    forecasts,
    p,
    idx,
    u?.times.some((s) => s.skipped),
  )
  if (diverted) {
    p = diverted.p
    idx = diverted.idx
  }
  if (!p) return
  const byStop = new Map(forecasts.map((s) => [s.station, s]))
  const current = byStop.get(station)
  const dwell = v.status === 1 || idx === 0
  if (idx === 0 && (current?.departure ?? 0) > ts + 120) return
  const times = p.typical.slice()
  let eta = current?.arrival || current?.departure
  if (!eta) eta = dwell ? ts : ts + (v.status === 0 ? 9 : 40)
  if (dwell) eta = Math.min(eta, v.report || ts, ts)
  else eta = clamp(eta, ts + 1, ts + 600)
  let bias = eta - times[idx * 2]
  for (let j = 0; j < p.stops.length; j++) {
    const update = j > idx ? byStop.get(p.stops[j]) : null
    const a = 2 * j
    if (update?.arrival) bias = update.arrival - times[a]
    times[a] = Math.max(
      times[a] + bias,
      j > idx ? times[a - 1] + Math.max(10, (p.dist[j] - p.dist[j - 1]) / 20) : -Infinity,
    )
    times[a + 1] = Math.max(
      times[a] + (p.stops.length - 1 === j ? 0 : 12),
      update?.departure ?? times[a + 1] + bias,
    )
    if (j === idx) {
      // A vehicle report often still says STOPPED_AT the previous station
      // while TripUpdate has already advanced to the next one. Anchor dwell
      // to the report timestamp so each poll doesn't restart the same stop.
      const departure = current?.departure ?? eta + 18
      times[a + 1] = Math.max(eta + (j === p.stops.length - 1 ? 0 : 8), departure)
    }
  }
  if (idx && !dwell) {
    const duration = Math.max(
      30,
      (p.dist[idx] - p.dist[idx - 1]) / 20,
      p.typical[idx * 2] - p.typical[idx * 2 - 1],
    )
    times[2 * idx - 1] = Math.min(ts - 1, eta - duration)
    times[2 * idx - 2] = times[2 * idx - 1] - 15
  }
  return { id: v.id, p, times, live: true, reported: v.report, from: idx }
}

export function traffic(data, reports, t) {
  const result = new Map(),
    missing = [],
    fresh = []
  for (const [key, group] of Object.entries(feeds)) {
    const feed = reports[key]
    if (!feed || Math.abs(feed.timestamp - t) > 125) {
      missing.push(...group.split(' '))
      continue
    }
    fresh.push(key)
    for (const vehicle of feed.vehicles) {
      const train = match(data, vehicle, feed.updates.get(vehicle.id), feed.timestamp)
      if (!train || train.times.at(-1) < t - 20) continue
      // Some snapshots contain several reports with the same trip ID.
      const previous = result.get(train.id)
      if (!previous || train.reported > previous.reported) result.set(train.id, train)
    }
  }
  if (missing.length)
    for (const train of schedules(data, t, missing)) {
      if (!result.has(train.id)) result.set(train.id, train)
    }
  return { trains: [...result.values()], fresh }
}

// Acceleration, cruising, and braking integrate to the actual inter-stop distance.
export function stateAt(train, t) {
  const { p, times, from = 0 } = train
  let i = from
  while (i < p.stops.length - 1 && times[i * 2 + 1] < t) i++
  const a = times[2 * i],
    end = p.dist[i]
  if (!i || t >= a) return { i, d: end, speed: 0, stopped: true, eta: 0 }
  const b = times[2 * i - 1],
    duration = Math.max(1, a - b),
    f = clamp((t - b) / duration, 0, 1)
  const r = 0.18
  const progress = f < r ? (f * f) / (2 * r) : f > 1 - r ? 1 - r - (1 - f) ** 2 / (2 * r) : f - r / 2
  const distance = end - p.dist[i - 1]
  const speed = Math.min(24.55, (clamp(Math.min(f, 1 - f) / r, 0, 1) * distance) / (duration * (1 - r)))
  return { i, d: p.dist[i - 1] + (progress * distance) / (1 - r), speed, stopped: false, eta: a - t }
}
export function demoTrain(p, idx = 0, t = now()) {
  return {
    id: 'SIM_' + p.shape,
    p,
    times: timedStops(p.typical, t - p.typical[idx * 2]),
    live: false,
    demo: true,
  }
}
export function nearest(trains, line, x, y, t = now()) {
  let chosen,
    min = Infinity
  for (const train of trains) {
    if (train.p.line !== line) continue
    const s = stateAt(train, t)
    const [tx, ty] = point(train.p, s.d)
    const cost = Math.hypot(x - tx, y - ty) + (s.i === train.p.stops.length - 1 ? 1000 : 0)
    if (cost < min) {
      min = cost
      chosen = train
    }
  }
  return chosen
}
