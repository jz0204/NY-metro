import { clamp, point } from './network.js'
import { corridorAt } from './railway.js'

// Representative timbres rather than measurements of a particular car.
// Reduction, gear teeth, inverter starting tone and successive PWM bands.
const trains = {
  R46: [5.63, 75, 0],
  R62: [5.79, 76, 0],
  R62A: [5.79, 76, 0],
  R68: [5.41, 73, 0],
  R68A: [5.48, 73, 0],
  R142: [5.02, 72, 423, 107, 3.6, 7.8, 13.8],
  R142A: [5.21, 73, 345, 126, 4.7, 10.6, 15.9],
  R143: [5.04, 73, 367, 123, 4.9, 9.8, 15.5],
  R160: [5.07, 74, 443, 102, 3.6, 8.1, 14.4],
  R179: [5.16, 76, 398, 111, 5.3, 9.9, 16.1],
  R188: [5.21, 73, 345, 126, 4.7, 10.6, 15.9],
  R211A: [5.14, 74, 534, 104, 4.4, 9.9, 15.8],
  R211T: [5.14, 74, 534, 104, 4.4, 9.9, 15.8],
  R211S: [5.14, 74, 534, 104, 4.4, 9.9, 15.8],
}

export function traction(model, speed, applied) {
  const [reduction, teeth, base, rate, low, mid, high] = trains[model] ?? trains.R160
  const wheel = speed / (Math.PI * 0.813)
  const shaft = reduction * wheel
  const ac = base > 0
  const underPower = Math.max(0, applied)
  const brake = Math.max(0, -applied) * Math.min(1, speed / 0.48)
  const roll = Math.min(1, speed / 15)
  const slip = underPower * 2.86 - brake * 1.96
  const torque = (underPower + 0.76 * brake * Math.min(speed * 0.29, 1)) * Math.min(1, speed / 0.65)
  const carrier = !ac
    ? 0
    : speed < low
      ? base + rate * speed
      : speed < mid
        ? base * 1.24 + 0.68 * rate * (speed - low)
        : speed < high
          ? base * 1.38 + 0.52 * rate * (speed - mid)
          : base * 1.52 + 0.28 * rate * (speed - high)
  const field = ac ? shaft * 2 + slip : shaft * 3.07
  return { ac, carrier, field, torque, brake, roll, gear: wheel * teeth, shaft }
}

// Signed curvature over 32 metres. Sample the chords to avoid abrupt squeals
// at the seams of two map segments or a +/-pi wrap in the track bearing.
export function bend(p, d) {
  const a = point(p, d - 16),
    b = point(p, d),
    c = point(p, d + 16)
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    ex = c[0] - b[0],
    ey = c[1] - b[1]
  return Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey) / 16
}

export function ears(s, head = 0) {
  const { walker: w, spec } = s,
    cab = s.camera === 'Cab'
  const z = cab ? 0.615 : w.z,
    x = cab ? 0.748 : w.x,
    yaw = cab ? head : w.yaw
  const eye = s.d + spec.total * 0.5 - z
  const sky = !!corridorAt(s.p, eye)?.[1]
  const platform =
    w.outside ||
    Math.min(Math.abs(eye - s.p.dist[s.i]), Math.abs(eye - (s.p.dist[s.i - 1] ?? -Infinity))) <
      spec.total * 0.5 + 16
  const hall = w.area === 'stairs'
  const exposed = w.outside ? 1 : s.door
  const reverb = hall ? 0.62 : sky ? 0.04 + 0.055 * exposed : (platform ? 0.21 : 0.29) + 0.38 * exposed
  const filter = hall ? 1150 : w.outside ? 14100 : (cab ? 3100 : 4500) + s.door * 5200 + (sky ? 0 : 940)
  const pan = (sx, sz) =>
    clamp(
      ((sx - x) * Math.cos(yaw) + (sz - z) * Math.sin(yaw)) / Math.hypot(sx - x, sz - z, 1.7),
      -0.94,
      0.94,
    )
  const turn = bend(s.p, eye)
  return { x, z, eye, sky, platform, hall, pan, reverb, filter, turn }
}

// Intersect all four axles of the nearest cars with a representative 39 ft
// rail grid. Keep sub-frame timing even at low frame rates. The front of
// the train is half a consist ahead of the position on the map.
export function impacts(spec, before, after, listener, elapsed) {
  if (!Number.isFinite(before) || after <= before || after - before > 36 || elapsed <= 0) return []
  const out = []
  const pitch = 39 * 0.3048
  const { length, cars, total } = spec
  const from = Math.max(0, Math.floor((listener - 18) / length)),
    to = Math.min(cars - 1, Math.floor((listener + 18) / length))
  for (let car = from; car <= to; car++) {
    for (const truck of [2.36, length - 2.36])
      for (const wheel of [-0.91, 0.91]) {
        const z = car * length + truck + wheel
        const range = Math.abs(z - listener)
        if (range > 18) continue
        const a = before + total * 0.5 - z,
          b = after + total * 0.5 - z
        for (let joint = Math.floor(a / pitch) + 1; joint <= Math.floor(b / pitch); joint++) {
          const dt = ((joint * pitch - a) / (b - a)) * elapsed
          out.push({
            z,
            dt,
            variant: (joint + car + (wheel > 0 ? 2 : 0)) & 3,
            weight: 1 / (1 + (range / 5.8) ** 2),
          })
        }
      }
  }
  return out.sort((a, b) => a.dt - b.dt)
}
