// These dimensions drive the physical seat shells, walking clearances,
// seated camera and click targets. Each bay starts after a doorway reveal.
export const doorPositions = ({ length, doors }) =>
  Array.from({ length: doors }, (_, j) => 2.32 + ((length - 4.64) * j) / (doors - 1))
export const hasPairs = ({ model }) => /^R(46|68)/.test(model)

export function bayLayout(spec, start, end) {
  if (spec.gangway && end > spec.length - 0.2) end -= 0.493
  const mixed = hasPairs(spec) && end - start > 4
  const pad = mixed ? 1.34 : 0
  const length = end - start - 2 * pad
  const count = Math.max(1, Math.round((length - 0.066) / 0.478))
  const spacing = (length - 0.066) / count
  const pairs = mixed
    ? [
        { z: start + 0.369, facing: 1 },
        { z: end - 0.369, facing: -1 },
      ]
    : []
  return { start: start + pad, length, count, spacing, pairs }
}

export function placesInCar(spec) {
  const poses = []
  const doors = doorPositions(spec)
  const w = spec.width * 0.5
  for (let i = 0; i < doors.length; i++) {
    const bay = bayLayout(
      spec,
      doors[i] + 0.67,
      i === doors.length - 1 ? spec.length - 0.109 : doors[i + 1] - 0.67,
    )
    for (const side of [-1, 1]) {
      for (let j = 0; j < bay.count; j++) {
        poses.push({
          x: side * (w - 0.397),
          z: bay.start + 0.033 + (j + 0.5) * bay.spacing,
          yaw: -side * 1.36,
          paired: false,
        })
      }
      for (const { z, facing } of bay.pairs) {
        for (const dx of [0.394, 0.831]) {
          poses.push({
            x: side * (w - dx),
            z: z + 0.031 * facing,
            yaw: (facing > 0 ? Math.PI : 0) + side * facing * 0.14,
            paired: true,
          })
        }
      }
    }
  }
  return poses
}

export function nearestPlace(places, x, z) {
  let best = Infinity,
    chosen = null
  for (const seat of places) {
    const d = (seat.x - x) ** 2 + (seat.z - z) ** 2
    if (d < best) {
      best = d
      chosen = seat
    }
  }
  return [chosen, Math.sqrt(best)]
}

// Locate actual seating positions under the central portion of each side
// window. Avoid the mullion between the two panes and the last end wall.
export function windowPlaces(spec) {
  const doors = doorPositions(spec)
  const seats = placesInCar(spec)
  const result = []
  for (let i = 0; i < doors.length - 1; i++) {
    const start = doors[i] + 0.67
    const span = (doors[i + 1] - 0.67 - start) / 2
    for (const side of [-1, 1])
      for (const pane of [0, 1]) {
        const z = start + (pane + 0.5) * span
        // A paired seat already faces down the car. Turn towards the glass
        // from the outer position, keeping the nearest seat as the anchor.
        const [seat] = nearestPlace(seats, side * (spec.width * 0.5 - 0.396), z)
        if (!seat) continue
        result.push({ ...seat, z: clampHead(seat.z, z, span), yaw: side * Math.PI * 0.5 })
      }
  }
  return result
}

function clampHead(anchor, center, span) {
  const limit = Math.max(0.04, span * 0.5 - 0.513)
  return Math.max(center - limit, Math.min(center + limit, anchor))
}
