import { clamp, family, stateAt } from './network.js'

export function adjacentTrains(trains, p) {
  return trains.filter((t) => family(t.p.line) === family(p.line) && t.p.direction !== p.direction)
}

// Match stops by ID because the first index can change after a diversion.
// The train in the game follows its own alignment and never jumps on a poll.
export function nextForecast(service, simulation, i = simulation.i) {
  if (!service || !service.live || service.id !== simulation.train.id) return null
  if (service.p.line !== simulation.p.line || service.p.direction !== simulation.p.direction) return null
  const idx = service.p.stops.indexOf(simulation.p.stops[i])
  if (idx < (service.from || 0)) return null
  const arrival = service.times[idx * 2],
    departure = service.times[idx * 2 + 1]
  if (!Number.isFinite(arrival) || !Number.isFinite(departure) || departure < simulation.clock - 20)
    return null
  return { arrival, departure }
}

// Distance needed to accelerate to cruise, hold it, and brake to zero.
// A requested time that's too short is still subject to normal train physics.
export function approachSpeed(distance, speed, seconds, maximum) {
  if (seconds < 4 || distance < 5 || maximum <= 0) return maximum
  const canCover = (v) => {
    const pull = Math.min(seconds, Math.abs(v - speed) / (v > speed ? 0.86 : 1.05))
    const brake = Math.min(seconds - pull, v / 1.05)
    return v * seconds + ((speed - v) * pull) / 2 - (v * brake) / 2
  }
  if (canCover(maximum) <= distance) return maximum
  let lo = 0,
    hi = maximum
  for (let j = 0; j < 11; j++) {
    const mid = (lo + hi) / 2
    if (canCover(mid) < distance) lo = mid
    else hi = mid
  }
  return Math.min(maximum, Math.max(1.5, hi))
}

export function arrivalsAt(trains, id, time) {
  const arrivals = []
  for (const train of trains) {
    const i = train.p.stops.indexOf(id)
    if (
      i < 0 ||
      i === train.p.stops.length - 1 ||
      i < stateAt(train, time).i ||
      train.times[2 * i + 1] < time
    )
      continue
    arrivals.push([train, train.times[2 * i]])
  }
  return arrivals.sort((a, b) => a[1] - b[1])
}
