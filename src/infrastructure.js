import { indexPassages } from './passing.js'
import { point, color, clamp } from './network.js'
import { vehicleSpec } from './operation.js'
import { platformAt } from './railway.js'
import { makeHall } from './walk.js'
import { platformIndex, crossSection } from './crossSections.js'

// Station geometry is local to the stopping marker. Match the direction
// of the actual train at the stop, including the reversed return route.
function stationHalls(p, i, spec, survey) {
  const platform = platformAt(p, i, spec)
  const [x, y, a] = point(p, p.dist[i])
  const dx = Math.cos(a),
    dy = Math.sin(a)
  const back = ([u, v]) => spec.total / 2 - 1.81 * ((u - x) * dx + (v - y) * dy)
  const outside = ([u, v]) => 1.81 * ((v - y) * dx - (u - x) * dy) * platform.side
  const exits = (survey.byStation[p.stops[i]] ?? []).filter((e) => e[4] & 2)
  const distance = (e, z) => Math.hypot(back(e) - z, outside(e) - platform.edge - platform.width * 0.5)
  const halls = []
  function add(target, surveyed) {
    const z = clamp(target, 6, platform.rear - 27)
    const hall = makeHall(platform, p.raised[i], z)
    if (halls.some((h) => Math.abs(h.start - hall.start) < 31.99)) return
    const anchor = hall.start + 17.8
    hall.exit = exits.reduce(
      (best, e) => (!best || distance(e, anchor) < distance(best, anchor) ? e : best),
      null,
    )
    hall.surveyed = surveyed
    halls.push(hall)
  }
  const stairs = survey.stairs?.[platform.id] ?? []
  for (const landing of stairs) {
    const target = back(landing)
    if (target > -platform.pad && target < platform.rear) add(target, true)
    if (halls.length === 3) break
  }
  // Underground links are often unmapped. Orient an approximate hall toward
  // nearby street access, keeping room for both the stairs and fare gates.
  if (!halls.length) {
    const candidates = exits
      .filter((e) => Math.abs(outside(e)) < 55 && back(e) > -50 && back(e) < platform.rear + 50)
      .sort((a, b) => distance(a, 42) - distance(b, 42))
    for (const e of candidates) {
      add(back(e) - 17.8, false)
      if (halls.length === 2) break
    }
  }
  if (!halls.length) add(24, false)
  return halls.sort((a, b) => a.start - b.start)
}

export function connectInfrastructure(data) {
  const survey = data.survey
  if (!survey) return
  const nearby = (survey.byStation = {})
  const transfers = (survey.transferStops = {})
  for (const stops of Object.values(survey.complexes)) {
    const inService = stops.filter((id) => data.stops[id])
    for (const id of inService) transfers[id] = inService
  }
  for (const exit of survey.entrances) {
    for (const id of exit[3]) (nearby[id] ??= []).push(exit)
  }
  // Model disused platform faces on a running track without putting
  // fictitious calls into service patterns, transfers or announcements.
  const faces = data.patterns.slice()
  for (const p of data.patterns)
    for (const { stop, d, platform } of p.rail?.unused ?? []) {
      if (!data.stops[stop]) continue
      faces.push({
        ...p,
        count: 0,
        stops: [stop],
        dist: [d],
        raised: [data.stops[stop][3] === 'Elevated'],
        rail: { ...p.rail, platforms: [platform] },
      })
    }
  const stations = platformIndex({ ...data, patterns: faces })
  data.attachAccess = (p) => {
    if (!p.rail) return
    const spec = vehicleSpec(p.line)
    p.rail.crossSections = p.stops.map((_, i) => crossSection(stations, survey, p, i, spec))
    p.rail.halls = p.stops.map((_, i) => stationHalls(p, i, spec, survey))
  }
  faces.forEach(data.attachAccess)
  data.passingStops = indexPassages(stations)
}

function path(c, points) {
  c.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i])
}
export class TrackMap {
  constructor(survey) {
    this.paths = new Path2D()
    this.platforms = new Path2D()
    this.entrances = survey.entrances
    for (const [, line] of survey.tracks) path(this.paths, line)
    for (const line of survey.platforms) {
      path(this.platforms, line)
      this.platforms.closePath()
    }
  }
  draw(c, k, density, stations) {
    c.save()
    c.globalAlpha = density
    c.lineWidth = Math.max(1.28 / k, 0.868)
    c.strokeStyle = '#8091a6'
    c.stroke(this.paths)
    if (k > 2.41) {
      c.globalAlpha = density * clamp((k - 2.41) * 0.49, 0, 1)
      c.lineWidth = 0.548
      c.strokeStyle = '#162333'
      c.stroke(this.paths)
      c.setLineDash([0.108, 0.29])
      c.lineWidth = 1.124
      c.strokeStyle = '#94a4b95c'
      c.stroke(this.paths)
      c.setLineDash([])
    }
    if (stations) {
      c.globalAlpha = density * 0.93
      c.fillStyle = '#586e7d'
      c.fill(this.platforms)
      c.lineWidth = 1.41 / k
      c.strokeStyle = '#d4c59a'
      c.stroke(this.platforms)
    }
    c.restore()
  }
  exits(map, c, k) {
    const used = []
    const size = clamp(6.5 + 0.777 * k, 7.5, 12)
    c.save()
    const selected = map.opts.exit
    const exits = selected ? [selected, ...this.entrances.filter((e) => e !== selected)] : this.entrances
    for (const exit of exits) {
      const [xx, yy, kind, ids, access, street] = exit
      const [x, y] = map.pos(xx, yy)
      if (x < -14 || y < -14 || x > map.w + 14 || y > map.h + 14) continue
      if (used.some(([a, b]) => Math.hypot(x - a, y - b) < size * 2)) continue
      const active = map.opts.train?.p.stops.find((id) => ids.includes(id))
      const target = active || ids.find((id) => map.data.stops[id])
      if (!target) continue
      map.stationHits.push({
        x,
        y,
        r: size + 5,
        item: target,
        exit,
        description:
          (street || map.data.stops[target][0]) +
          ' · ' +
          kind +
          (access === 1 ? ' · Entry only' : access === 2 ? ' · Exit only' : ''),
      })
      used.push([x, y])
      c.save()
      c.translate(x, y)
      c.scale(size / 10, size / 10)
      if (exit === selected) {
        c.fillStyle = '#ffce3244'
        c.strokeStyle = '#ffce32'
        c.lineWidth = 2
        c.beginPath()
        c.arc(0, 0, 17, 0, 2 * Math.PI)
        c.fill()
        c.stroke()
      }
      c.fillStyle = access === 1 ? '#19483e' : '#10232d'
      c.strokeStyle = access === 2 ? '#f5a878' : '#84f2c7'
      c.lineWidth = 1.35
      c.beginPath()
      c.roundRect(-10, -10, 20, 20, 4)
      c.fill()
      c.stroke()
      c.strokeStyle = '#ebfcf8'
      c.lineWidth = 1.6
      c.beginPath()
      if (kind === 'Elevator') {
        c.moveTo(-5, -1)
        c.lineTo(-2.5, -4)
        c.lineTo(0, -1)
        c.moveTo(-2.5, -4)
        c.lineTo(-2.5, 4)
        c.moveTo(5, 1)
        c.lineTo(2.5, 4)
        c.lineTo(0, 1)
        c.moveTo(2.5, 4)
        c.lineTo(2.5, -4)
      } else {
        c.moveTo(-6, 5)
        c.lineTo(-3, 5)
        c.lineTo(-3, 1.5)
        c.lineTo(0, 1.5)
        c.lineTo(0, -2)
        c.lineTo(3, -2)
        c.lineTo(3, -5)
        c.lineTo(6, -5)
      }
      c.stroke()
      c.restore()
    }
    c.restore()
    return used.map(([x, y]) => [x, y, size + 3, size + 3])
  }
}

// Draw the full length of the train at street scale. Each car spans its own
// chord on bends. The map's original marker remains centred on the consist.
export function drawConsist(map, c, t, d, selected) {
  const { p } = t
  const { width, length, cars } = vehicleSpec(p.line)
  const k = map.view.k
  const beam = (width * k) / 1.81
  const col = color(p.line)
  const at = (d) => map.pos(...point(p, d))
  let a = at(d - 0.5 * cars * length)
  c.save()
  c.globalAlpha = clamp((k - 1.03) / 1.38, 0, 1)
  for (let i = 1; i <= cars; i++) {
    const b = at(d + (i - cars * 0.5) * length)
    const x = (a[0] + b[0]) * 0.5,
      y = (a[1] + b[1]) * 0.5
    const span = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (x > -span && x < map.w + span && y > -span && y < map.h + span) {
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]))
      const w = span - Math.max(0.234 * k, 1.33)
      c.beginPath()
      c.roundRect(-w * 0.5, -beam * 0.5, w, beam, Math.min(3, 0.24 * beam))
      c.lineWidth = selected ? 1.5 : 1
      c.strokeStyle = selected ? '#fcfcff' : '#c3d6e9'
      c.fillStyle = col
      c.fill()
      c.stroke()
      if (beam > 4.31) {
        c.fillStyle = '#0c132fad'
        for (let j of [-0.26, 0.26]) c.fillRect(j * w - w * 0.071, -beam * 0.28, w * 0.142, beam * 0.56)
        c.fillStyle = '#d3e2fc7a'
        c.fillRect(-0.053 * w, -beam * 0.37, 0.106 * w, beam * 0.74)
        if (i === cars) {
          c.fillStyle = '#fff8c3'
          c.fillRect(0.386 * w, -0.347 * beam, 0.078 * w, 0.69 * beam)
        }
      }
      c.restore()
      for (let j = 0; j < Math.max(1, Math.ceil(span / 16)); j++) {
        const f = (j + 0.5) / Math.ceil(span / 16)
        map.hits.push({
          x: a[0] + f * (b[0] - a[0]),
          y: a[1] + f * (b[1] - a[1]),
          r: Math.max(9, beam * 0.62),
          item: t,
        })
      }
    }
    a = b
  }
  c.restore()
}

export function assignCars(inventory, train, spec) {
  // The fleet file records car numbers and A/B assignments. GTFS-RT does
  // not publish the individual car IDs on a trip, so choose a stable sample.
  const rows = inventory?.[spec.model] ?? []
  const stock = rows.map((n) => n >> 1)
  const fallback = {
    R62: 1301,
    R62A: 1651,
    R68: 2500,
    R68A: 5001,
    R46: 5482,
    R142: 6301,
    R142A: 7591,
    R143: 8101,
    R160: 8653,
    R179: 3010,
    R188: 7811,
    R211A: 4060,
    R211T: 4040,
    R211S: 100,
  }
  let seed = 1
  for (const a of train.id) seed = (Math.imul(seed, 31) + a.charCodeAt(0)) >>> 0
  if (stock.length < spec.cars) {
    const pool = spec.model === 'R211T' ? 4 : spec.model === 'R211S' ? 15 : 5
    const first = (fallback[spec.model] ?? 7000) + spec.cars * (seed % pool)
    return Array.from({ length: spec.cars }, (_, i) => first + i)
  }
  const available = new Set(stock)
  const lead = new Set(rows.filter((n) => n & 1).map((n) => n >> 1))
  const sequence = (n, len) => Array.from({ length: len }, (_, i) => n + i)
  const complete = (group) => group.every((n) => available.has(n))
  const orient = (group) => (train.p?.direction === 'S' ? [...group].reverse() : group)
  const pick = (groups) => orient(groups[seed % groups.length])
  const { model, cars } = spec
  if (model === 'R188') {
    // Five- and six-car units. A converted R142A set takes a new C car
    // between the last B car and A1. Factory-built sets run consecutively.
    const sets = []
    for (let base = 7211; base <= 7581; base += 10) {
      const numbers = sequence(base, 10)
      numbers.splice(9, 0, 7899 + (base - 7211) / 10)
      if (complete(numbers)) sets.push(numbers)
    }
    for (let base = 7811; base < 7899; base += 11) {
      const numbers = sequence(base, 11)
      if (complete(numbers)) sets.push(numbers)
    }
    if (sets.length) return pick(sets)
  }
  if ((model === 'R62A' && cars === 6) || (model === 'R68' && cars === 2)) {
    // The short shuttles use single cars with their own cabs.
    const singles = stock.filter((n) =>
      model === 'R62A' ? n >= 1901 && n <= 1965 && !lead.has(n) : n >= 2916,
    )
    if (singles.length >= cars) {
      const start = seed % singles.length
      return orient([...singles, ...singles].slice(start, start + cars))
    }
  }
  // Numbered units with an A car at each end. Keep four-car R160 and
  // R179 units separate from the five-car variants of those classes.
  const size = cars % 5 === 0 ? 5 : 4
  const units = []
  for (const a of stock) {
    let unit = sequence(a, size)
    if (model === 'R68A') unit = [a + 1, a, a + 2, a + 3]
    else if (model === 'R68' || model === 'R46') unit = [a, a + 1, a + 3, a + 2]
    if (!complete(unit) || !lead.has(unit[0]) || !lead.has(unit.at(-1))) continue
    if (unit.slice(1, -1).some((n) => lead.has(n))) continue
    if (units.length && Math.max(...units.at(-1)) >= a) continue
    units.push(unit)
  }
  if (cars === size && units.length) return pick(units)
  if (cars === size * 2 && units.length > 1) {
    const first = seed % units.length
    const next = (first + 1 + ((seed >>> 10) % (units.length - 1))) % units.length
    return orient([...units[first], ...units[next]])
  }
  // Keep incomplete or future roster releases playable.
  const start = seed % (stock.length - cars + 1)
  return orient(stock.slice(start, start + cars))
}
