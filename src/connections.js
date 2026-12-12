import { demoTrain, order } from './network.js'
import { arrivalsAt } from './tracking.js'

// Show the next usable trip for each service in each direction. Two platforms
// with the same name need an explicit complex match to count as a transfer.
export function connections(data, trains, id, time, current) {
  const stops = data.survey?.transferStops[id] ?? [id]
  const choices = new Map()
  const key = (p, stop) => [stop, p.line, p.direction].join('/')
  for (const stop of stops) {
    for (const [train, arrival] of arrivalsAt(trains, stop, time)) {
      if (train.id === current?.id) continue
      const code = key(train.p, stop)
      if (!choices.has(code)) choices.set(code, { train, stop, arrival, code })
    }
    for (const line of order) {
      for (const route of data.byLine[line]) {
        const code = key(route, stop)
        if (choices.has(code)) continue
        const idx = route.stops.indexOf(stop)
        if (idx < 0 || idx === route.stops.length - 1 || !route.typical) continue
        const train = demoTrain(route, idx, time)
        if (train.id !== current?.id) choices.set(code, { train, stop, arrival: Infinity, code })
      }
    }
  }
  return [...choices.values()].sort(
    (a, b) => a.arrival - b.arrival || order.indexOf(a.train.p.line) - order.indexOf(b.train.p.line),
  )
}

export const estimate = (seconds) =>
  seconds <= 10 ? 'Now' : seconds < 60 ? '< 1 min' : Math.ceil(seconds / 60) + ' min'

// Only show departures aligned with this platform's direction. A local
// simulation can be hours ahead of the live clock, so label the player's
// train independently and derive all other predictions from wall time.
export function stationDisplay(sim, id, wall, p = sim.p) {
  const atStop = p === sim.p && sim.aligned && p.stops[sim.i] === id
  const rows = []
  if (atStop) {
    rows.push([p.line, p.dest, sim.last ? 'Last stop' : sim.open ? 'Boarding' : 'Stopped', 'Simulation'])
  }
  const platform = p.rail?.platforms[p.stops.indexOf(id)]?.[3]
  const reports = sim.departures
  const trains = reports && Math.abs(wall - reports.wall) < 70 ? reports.trains : []
  for (const [train, arrival] of arrivalsAt(trains, id, wall)) {
    if (train.p.direction !== p.direction || (atStop && train.id === sim.train.id)) continue
    const other = train.p.rail?.platforms[train.p.stops.indexOf(id)]?.[3]
    if (other != null && platform != null && other !== platform) continue
    if ((other == null || platform == null) && p.line !== train.p.line) continue
    rows.push([train.p.line, train.p.dest, estimate(arrival - wall), train.live ? 'Live' : 'Schedule'])
    if (rows.length === 2) break
  }
  return rows
}
