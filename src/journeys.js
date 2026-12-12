import { bridgePlans } from './crossings.js'
import { demoTrain, stateAt } from './network.js'

// Starting points on real service patterns. The same station stops, controls,
// train, geometry and train physics are used as for a train picked on the map.
export const journeys = [
  {
    id: 'east',
    name: 'Manhattan Bridge',
    line: 'Q',
    direction: 'N',
    sky: 'gold',
    mode: 'ride',
    side: -1,
    bridge: 'manhattan',
    metres: 819,
  },
  {
    id: 'central',
    name: 'Grand Central',
    line: '7',
    direction: 'N',
    sky: 'local',
    mode: 'walk',
    stop: '723',
  },
  {
    id: 'williamsburg',
    name: 'Williamsburg Bridge',
    line: 'J',
    direction: 'N',
    sky: 'day',
    mode: 'drive',
    bridge: 'williamsburg',
    metres: 803,
  },
  { id: 'woodside', name: 'Woodside', line: '7', direction: 'N', sky: 'night', mode: 'walk', stop: '712' },
  {
    id: 'bay',
    name: 'Jamaica Bay',
    line: 'A',
    direction: 'N',
    sky: 'dawn',
    mode: 'ride',
    side: 1,
    bridge: 'swing',
    metres: 196,
  },
  {
    id: 'valley',
    name: 'Manhattan Valley',
    line: '1',
    direction: 'N',
    sky: 'gold',
    mode: 'drive',
    bridge: 'arch',
    metres: 65,
  },
  {
    id: 'gangway',
    name: 'Open gangway',
    line: 'G',
    direction: 'N',
    sky: 'local',
    mode: 'ride',
    stop: 'G33',
  },
  {
    id: 'stapleton',
    name: 'Stapleton',
    line: 'SI',
    direction: 'N',
    sky: 'dawn',
    mode: 'walk',
    stop: 'S29',
  },
]

export function startJourney(data, item, at) {
  const possibilities =
    data.byLine[item.line]?.filter((p) => p.direction === item.direction).sort((a, b) => b.count - a.count) ??
    []
  for (const p of possibilities) {
    const { bridge, metres, stop } = item
    if (stop && p.stops.includes(stop)) return demoTrain(p, p.stops.indexOf(stop), at)
    if (!bridge) continue
    const crossing = bridgePlans(p, data.corridors?.piers).find((x) => x.type === bridge)
    if (!crossing) continue
    const d = crossing.from + metres
    const i = p.dist.findIndex((end) => d < end)
    if (i < 1) continue
    const train = demoTrain(p, i, at)
    const lo = train.times[i * 2 - 1],
      hi = train.times[i * 2]
    if (!(lo < hi)) continue
    // Invert the same acceleration curve as real-time interpolation.
    // Shift the timetable to place the train here at the current instant.
    let a = lo,
      b = hi
    for (let j = 0; j < 28; j++) {
      const t = (a + b) * 0.5
      if (stateAt(train, t).d < d) a = t
      else b = t
    }
    train.times = train.times.map((t) => t + (at - a))
    return train
  }
  return null
}
