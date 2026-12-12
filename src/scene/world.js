import { passingAt } from '../passing.js'
import { stationStyle, wallFinish, barrel } from './architecture'
import { buildBlocks, groundLevel } from './city'
import { bridgeDeck, bridgeGround, expressDeck, structures } from './bridges'
import { Batch } from './renderer'
import { corridorAt, platformAt, trackSection } from '../railway'
import { concourse, hallSection } from '../walk'
import { stationSign, wayfinding } from './signs'

// The front cab stops at each distance marker. Cross sections are
// sampled from mapped tracks on the same level as the running line.
export function site(view, s) {
  const { p, spec } = view.sim
  let i = p.dist.findIndex((d) => d + 36 >= s)
  if (i < 0) i = p.dist.length - 1
  let platform = platformAt(p, i, spec)
  if (s > platform.marker + platform.pad && i + 1 < p.stops.length) platform = platformAt(p, ++i, spec)
  const passage = passingAt(view.passages, s)
  if (passage) platform = passage.platform
  const station = s >= platform.marker - platform.rear && s <= platform.marker + platform.pad
  const stop = passage?.stop ?? p.stops[i]
  const z = platform.marker - s
  let j = i
  if (i > 0 && s < (p.dist[i - 1] + p.dist[i] - spec.total) / 2) j--
  const stopStructure = view.data.stops[station ? stop : p.stops[j]][3]
  const section = corridorAt(p, s + view.offset)
  const facility = trackSection(p, s + view.offset)
  const structure =
    !station && (facility?.kind === 'elevated' || facility?.kind === 'bridge') ? 'Elevated' : stopStructure
  const tube = !station && facility?.kind === 'tube'
  const sky = station ? structure !== 'Subway' : (section?.[1] ?? structure !== 'Subway')
  const { side, width, edge, island } = platform
  const offsets = section?.[2]?.filter(
    (x) => Math.abs(x) < 15 && (!station || x * side < 0 || x * side >= edge + width + 1.08),
  )
  let tracks = station && platform.section ? platform.section.tracks : (offsets ?? [-3.95])
  if (facility?.name === 'Manhattan Bridge' && !station) {
    const bridge = structures(view).bridges.find((br) => br.name === facility.name)
    if (bridge)
      tracks = [-8.735, -4.53, 4.53, 8.735].map((x) => x + bridge.centre).filter((x) => Math.abs(x) > 1)
  }
  // A survey sample on the opposite side of a layer change can omit the last
  // few metres of the approach. Continue across that gap to the platform.
  if (!station && sky && !tracks.length) {
    for (const k of [i - 1, i]) {
      if (k < 0) continue
      const at = platformAt(p, k, spec)
      if (at.section?.tracks.length && s > at.marker - at.rear - 23 && s < at.marker + at.pad + 23) {
        tracks = at.section.tracks
        break
      }
    }
  }
  if (station && island && !tracks.some((x) => x * side > 0)) tracks.push(side * (width + 2 * edge))
  if (!tracks.length && !section && !platform.section) tracks.push(-3.95)
  const lo = Math.min(0, ...tracks),
    hi = Math.max(0, ...tracks)
  return {
    station,
    stop,
    passage,
    i,
    structure,
    sky,
    down: structure === 'Elevated',
    platform,
    facility,
    tube,
    tracks: tube ? [] : tracks,
    lo,
    hi,
    z,
  }
}

const steel = 0x434950,
  concrete = 0xada8a1
function track(b, x, near) {
  b.box(x, -0.39, 0, 3.72, 0.3, 4.02, 0xc7c9ca, 0.11, 0, 'skin0')
  for (const side of [-1, 1]) {
    b.box(x + side * 0.72, -0.099, 0, 0.105, 0.15, 4.015, 0x584138, 0.36)
    b.box(x + side * 0.72, -0.02, 0, 0.075, 0.05, 4.015, 0x969597, 1)
  }
  if (near)
    for (let i = -1.68; i < 2; i += 0.66) {
      b.box(x, -0.197, i, 2.41, 0.127, 0.21, 0x715c4d, 0.07, 0, 'mat0')
      for (const side of [-1, 1]) b.box(x + 0.72 * side, -0.127, i, 0.31, 0.045, 0.12, 0x635653, 0.48)
    }
  b.box(x - 1.27, 0.005, 0, 0.14, 0.13, 4.01, 0x565053, 0.56)
  b.box(x - 1.27, 0.14, 0, 0.28, 0.06, 4.01, 0x8a8274, 0.21)
}
function column(b, x, y, h, w, c) {
  b.box(x, y, 0, w * 0.45, h, w, c, 0.35)
  for (const s of [-1, 1]) b.box(x + w * 0.33 * s, y, 0, w * 0.14, h, w * 1.32, c, 0.41)
  b.box(x, y - h / 2 + 0.15, 0, w * 1.22, 0.3, w * 1.51, 0x494a4f, 0.37)
  b.box(x, y + h / 2 - 0.13, 0, w * 1.21, 0.26, w * 1.55, c, 0.31)
}
function fixtures(b, x, y, z, depth) {
  b.box(x, y, z, 0.27, 0.12, depth, 0x6d7178, 0.5)
  for (const side of [-1, 1])
    b.box(x + side * 0.05, y - 0.078, z, 0.065, 0.054, depth - 0.06, 0xf4fcff, 0, 1.24)
  b.add('plane', x, y - 0.127, z, 1.72, depth * 1.8, 1, 0x6f8391, 0, 1, 'halo', Math.PI / 2)
}
function trackLight(b, x, y) {
  b.box(x, y, 0, 0.31, 0.87, 0.24, 0x111412, 0.33)
  for (let j = 0; j < 3; j++) {
    b.disc(x, y + 0.255 - j * 0.25, 0.132, 0.21, 0x010207, 0, 0.34)
    b.disc(x, y + 0.255 - j * 0.25, 0.145, 0.145, j === 0 ? 0x4fff86 : 0x392b29, j === 0 ? 1.4 : 0)
  }
  b.pole(x, y - 0.75, 0, 0.087, 1.63, steel, 0.25)
}
// Cast-iron segmented lining, compression flanges and bundled conduits.
// A separate bore isolates this track from its opposite-direction partner.
function riverTube(b, i, near) {
  const small = b.view.sim.spec.width < 2.9
  const r = small ? 2.36 : 2.59,
    y = small ? 1.824 : 1.94
  b.add('lining', 0, y, 0, 2 * r, 2 * r, 4.12, 0xabaaa7, 0.196, 0, 'mat0')
  const high = near && !b.view.low
  const ribs = near ? 4 : 2
  for (let k = 0; k < ribs; k++) {
    const z = -2 + (4 * k) / ribs
    b.add('flange', 0, y, z, 2 * r, 2 * r, 0.077, 0x615e58, 0.475, 0, 'skin3')
  }
  if (near) {
    for (let j = -3; j <= 3; j++) {
      const a = j * 0.72,
        dx = (r - 0.052) * Math.sin(a),
        dy = (r - 0.052) * Math.cos(a)
      b.box(dx, y + dy, 0, 0.066, 0.033, 4.043, 0x5c554c, 0.29, 0, '', 0, 0, -a)
      if (high)
        for (let k = 0; k < 4; k++)
          b.add('dot', dx * 0.963, y + dy * 0.963, -1.97 + k, 0.047, 0.053, 0.049, 0x715d50, 0.51)
    }
  }
  for (const s of [-1, 1]) {
    const x = s * (r - 0.321)
    const n = near ? 6 : 3
    for (let j = 0; j < n; j++) {
      const height = 0.986 + j * 0.143
      const off = s * (Math.sqrt(r * r - (height - y) ** 2) - 0.16)
      if (high) b.pole(off, height, 0, 0.084, 4.102, j === 3 ? 0x674434 : 0x2a2323, 0.44, Math.PI / 2)
      else b.box(off, height, 0, 0.091, 0.093, 4.068, j === 3 ? 0x84644e : 0x202224, 0.35)
      if (near && i % 2 === 0) b.box(off, height, -0.83, 0.098, 0.108, 0.04, 0x655f57, 0.38)
    }
    b.box(x, 1.778, 0, 0.075, 0.124, 4.06, 0x594e3f, 0.52)
    b.box(x * 0.87, 0.496, 0, 0.42, 0.124, 4.034, 0x5f5b56, 0.21, 0, 'mat0')
    b.box(x * 0.79, 0.594, 0, 0.076, 0.109, 4.08, 0x938675, 0.41)
    if (near && i % 2 === 0) {
      b.box(x * 0.983, 1.46, -0.83, 0.051, 1.481, 0.062, 0x484747, 0.4)
      b.box(x * 0.878, 0.814, -0.83, 0.467, 0.061, 0.08, 0x837565, 0.45)
    }
  }
  if (i % 4 === 0) {
    const x = r - 0.665
    b.box(x, 3.112, 0, 0.113, 0.094, 1.35, 0x716459, 0.53, 0, '', 0, 0, -0.691)
    b.box(x - 0.087, 2.999, 0, 0.071, 0.079, 1.287, 0xffefd2, 0.14, 1.052)
    b.add('plane', x - 0.117, 2.965, 0, 0.911, 2.13, 1, 0xb58c5a, 0, 1, 'halo', Math.PI / 2, 0, -0.68)
    b.box(-x - 0.074, 2.986, 0, 0.108, 0.135, 0.453, 0xeb7b31, 0.2, 1.19)
    b.box(-r + 0.303, 2.219, 0, 0.269, 0.505, 0.684, 0x686660, 0.38, 0, 'skin3')
    b.box(-r + 0.448, 2.26, 0, 0.03, 0.109, 0.452, 0xe89236, 0.36)
  }
}

function tunnel(b, i, loc, near) {
  if (loc.tube) return riverTube(b, i, near)
  const { lo, hi } = loc
  const wallL = lo - 3.23,
    wallR = hi + 3.58,
    center = (wallR + wallL) / 2,
    span = wallR - wallL
  b.box(center, 4.58, 0, span + 0.16, 0.36, 4.05, 0x898188, 0, 0, 'mat0')
  b.box(center, 4.21, 0, span, 0.31, 0.32, 0x494740, 0.38)
  b.box(center, 4.04, 0, span, 0.085, 0.42, 0x595557, 0.41)
  for (const x of [wallR, wallL]) {
    const side = x > 0 ? 1 : -1
    b.box(x, 2.1, 0, 0.36, 4.9, 4.055, 0xb9b5b1, 0.03, 0, 'mat0')
    column(b, x - 0.27 * side, 1.87, 4.36, 0.28, steel)
    for (let j = 0; j < (near ? 7 : 2); j++) {
      const cable = x - side * (0.445 + (j % 3) * 0.032)
      const y = 0.42 + j * 0.205
      b.box(cable, y, 0, 0.083, 0.082, 4.066, j === 1 ? 0x925e32 : 0x242326, 0.36)
      if (near && i % 2 === 0) b.box(cable, y, -1.24, 0.097, 0.105, 0.053, 0x8d785e, 0.47)
    }
    b.box(x - 0.39 * side, 2.48, 0, 0.16, 0.23, 4.06, 0x65574f, 0.48)
    b.box(x - 0.4 * side, 2.655, 0, 0.15, 0.062, 4.06, 0x413c37, 0.32)
    if (near && i % 3 === 0) {
      b.box(x - 0.43 * side, 2.03, 0, 0.3, 0.64, 0.52, 0x5b615c, 0.51, 0, 'skin3')
      b.box(x - 0.605 * side, 2.12, 0, 0.044, 0.07, 0.34, 0xd9aa55, 0.26)
    }
  }
  const offsets = [0, ...loc.tracks].sort((a, b) => a - b)
  for (let k = 1; k < offsets.length; k++) {
    const mid = (offsets[k] + offsets[k - 1]) * 0.5
    if (offsets[k] - offsets[k - 1] > 3.63) column(b, mid, 1.87, 4.36, 0.33, steel)
  }
  if (i % 4 === 0) {
    fixtures(b, Math.min(wallR - 0.69, 2.87), 3.26, 0, 1.33)
    b.box(-1.886, 3.1, 0, 0.06, 0.18, 0.58, 0xffb760, 0, 1.6)
  }
  if (i % 19 === 0) trackLight(b, 2, 1.78)
}
function guard(b, x, z, w, h, depth = 0.052) {
  for (let k = 0; k < 3; k++) b.box(x, h - 0.32 * k, z, w, 0.044, depth, 0xb6b3a4, 0.88)
  for (let k = -1; k <= 1; k++) b.pole(x + (w - 0.04) * 0.5 * k, h - 0.48, z, 0.069, 1.02, 0xb5b5af, 0.8)
}
function stairs(b, loc, signs, r) {
  const { edge, side, marker, width } = loc.platform
  const x = edge + r.center,
    f = 1.102,
    top = f + r.height,
    y = top + 1.5
  b.z = -marker + r.start
  const total = r.steps
  const dz = 8 / total,
    dy = r.height / total
  for (let i = 0; i < total; i++) {
    const floor = f + (i + 1) * dy
    b.box(x, floor - 0.113, (i + 0.5) * dz, r.half * 2, 0.226, dz + 0.004, 0xada9a1, 0.14, 0, 'mat2')
    b.box(
      x,
      floor + 0.008,
      (i + 0.06) * dz,
      r.half * 2,
      0.02,
      0.062,
      i === 0 || i === total - 1 ? 0xf6c230 : 0xacaaa4,
      0.85,
    )
  }
  for (const dir of [-1, 1]) {
    const railX = x + r.half * dir
    const slope = -Math.atan2(r.height, 8)
    const len = Math.hypot(8, r.height)
    b.box(railX, f + r.height / 2 + 0.43, 4, 0.085, 0.96, len + 0.044, 0x726d63, 0.25, 0, 'mat2', slope)
    b.box(railX, f + r.height / 2 + 0.973, 4, 0.071, 0.064, len + 0.08, 0xdedbd2, 0.94, 0, '', slope)
    b.box(railX, f + r.height / 2 - 0.1, 4, 0.14, 0.54, len + 0.17, 0x414950, 0.49, 0, 'mat0', slope)
    for (let j = 0; j <= 4; j++)
      b.pole(railX, f + r.height * j * 0.25 + 0.514, 2 * j, 0.053, 0.99, 0xc3c1be, 0.96)
    if (loc.down) {
      b.box(railX, 2.12, 4, 0.075, 0.075, 8.08, 0xbfc0b3, 0.64)
      b.box(railX, 1.72, 4, 0.05, 0.047, 8.08, 0x8d8d87, 0.62)
      for (let j = 0; j <= 4; j++) b.pole(railX, 1.61, j * 2, 0.058, 1.02)
    }
  }
  if (loc.down) guard(b, x, 8.025, 2 * r.half, 2.13)
  b.box(x, 3.62, 0.07, 2.24, 0.37, 0.09, 0xffffff, 0, 0.52, signs.transfer)
  for (const dir of [-1, 1]) b.pole(x + dir * 0.83, 4.2, 0, 0.035, 0.83)
  const w = r.right - r.left,
    mid = edge + (r.left + r.right) * 0.5
  // Paid mezzanine with continuous stair well and lanes through the barriers.
  const ceiling = top + 3.01
  const floor = top
  for (let j = 0; j < 3; j++) {
    const z = 10 + j * 4
    b.box(mid, floor - 0.18, z, w, 0.36, 4.04, 0xf5f0e6, 0.18, 0, 'mat2')
    b.box(mid, ceiling + 0.15, z, w + 0.1, 0.3, 4.03, 0x8d8b83, 0.08, 0, 'mat0')
    for (const dir of [-1, 1]) {
      const wx = mid + dir * w * 0.5
      b.box(wx, y, z, 0.19, 3.7, 4.03, 0xbebfba, 0.045, 0, 'mat1')
      b.box(wx, y + 0.81, z, 0.242, 0.14, 4.03, 0x176557, 0.3)
      b.box(wx, y - 1.35, z, 0.242, 0.24, 4.03, 0x414141, 0.28)
    }
    fixtures(b, mid, ceiling - 0.21, z, 3.38)
  }
  b.box(mid, y, 19.9, w, 3.3, 0.23, 0xe4e3df, 0.05, 0, 'mat1')
  b.box(x, top + 1.04, 19.69, 1.72, 2.12, 0.13, 0x626f77, 0.48, 0, 'skin3')
  for (const dir of [-1, 1]) {
    b.box(x + dir * 0.425, top + 1.4, 19.612, 0.63, 0.74, 0.058, 0x161f24, 0.25)
    b.pole(x + dir * 0.11, top + 1, 19.55, 0.05, 0.52)
    const q = x + dir * 0.619
    b.round(q, top + 0.518, 16, 0.34, 1.036, 1.471, 0x8c9295, 0.63, 0, 'skin3')
    b.round(q, top + 1.054, 16, 0.353, 0.091, 1.54, 0x242931, 0.32)
    b.box(q, top + 1.05, 15.25, 0.184, 0.067, 0.062, 0x56ffa0, 0, 1.36)
    b.box(q, top + 1.117, 15.65, 0.19, 0.027, 0.29, 0x99dffd, 0, 0.51)
    if (w > 3.5) {
      b.box(q + dir * 0.49, top + 0.5, 16, 0.58, 1.03, 0.28, 0x343b40, 0.27)
      b.box(q + dir * 0.49, top + 0.88, 16, 0.35, 0.08, 0.31, 0x8f221e, 0.41)
    }
  }
  b.box(mid, top + 2.36, 17.8, 2.48, 0.61, 0.127, 0xffffff, 0, 0.59, signs.exit)
  b.box(mid, top + 2.35, 10.53, 2.63, 0.46, 0.113, 0xffffff, 0, 0.42, signs.dir)
  b.box(mid - w / 2 + 0.18, top + 1.51, 12.32, 0.24, 1.62, 1.153, 0xffffff, 0, 0.25, signs.art)
  if (w > 3) b.box(mid + w / 2 - 0.3, top + 1.06, 12.38, 0.56, 2.12, 1.03, 0xffffff, 0.1, 0.28, signs.fare)
  if (!loc.down) {
    // Walls follow the sides of the opening above the platform ceiling.
    for (const dir of [-1, 1]) {
      b.box(x + dir * (r.half + 0.09), 6.352, 4, 0.18, 4.28, 8.04, 0xefecea, 0.14, 0, 'mat1')
    }
    b.box(x, 6.352, -0.05, 2 * r.half + 0.28, 4.28, 0.16, 0xe6e5e1, 0.09, 0, 'mat1')
    b.box(x, ceiling + 0.12, 4, 2 * r.half + 0.4, 0.25, 8.02, 0x93969a, 0.07, 0, 'mat0')
    fixtures(b, x, ceiling - 0.274, 5.3, 3.4)
  }
}
// Other directional platforms are seen across the tracks through the windows
// and from the occupied platform, with their own structural and light rows.
function opposite(b, loc, i, face, style, sign, panels, near) {
  const { lo, hi, left, right } = face
  const w = hi - lo,
    mid = (lo + hi) * 0.5
  const post = left && right ? mid : left ? lo + Math.min(w * 0.61, 2.24) : hi - Math.min(w * 0.61, 2.24)
  b.box(mid, 0.46, 0, w, 1.22, 4.05, concrete, 0.09, 0, 'mat2')
  b.box(mid, 1.063, 0, w, 0.064, 4.034, 0xcfcfc9, 0.135, 0, 'mat2')
  for (const [edge, dir, active] of [
    [lo, 1, left],
    [hi, -1, right],
  ]) {
    if (active) {
      b.box(edge + dir * 0.26, 1.104, 0, 0.507, 0.036, 4.047, 0xffffff, 0.15, 0, 'tactile')
      b.box(edge, 0.917, 0, 0.059, 0.33, 4.062, 0xaba59d, 0.165)
      const x = edge + dir * 0.742
      fixtures(b, x, 4.28, 0, 3.71)
      if (i % 3 === 1) {
        b.box(x, 3.922, 0, 0.083, 0.414, 3.072, 0xffffff, 0, 0.394, sign)
        for (const side of [-1, 1]) b.pole(x, 4.17, side * 1.237, 0.033, 0.198)
      }
    } else if (loc.sky) {
      b.box(edge, 1.814, 0, 0.123, 1.504, 4.034, 0x6a6c70, 0.236)
      b.box(edge, 2.565, 0, 0.194, 0.104, 4.025, 0x757874, 0.366)
    }
  }
  if (loc.sky) {
    b.box(mid, 5.05, 0, w + 0.496, 0.154, 4.071, 0x5d6869, 0.4)
    b.box(mid, 4.837, 0, w + 0.498, 0.256, 0.223, 0x385448, 0.416)
  }
  if (!style.vault) {
    column(b, post, 2.92, 3.719, 0.321, style.steel)
    b.box(post, 4.54, 0, 0.361, 0.381, 4.057, style.steel, 0.313)
    if (i % 4 < 2)
      b.box(post, 2.68, 0, 0.415, 0.226, 0.519, 0xffffff, 0, 0.392, stationSign(b.view, style.id, true))
  }
  if (!near) return
  if (i % 8 === 3 && w > 3.4) {
    const x = mid + (left ? 0.613 : -0.613)
    b.box(x, 2.243, 0, 0.117, 1.84, 1.21, 0x17202a, 0.22)
    b.box(x, 2.24, 0, 0.14, 1.716, 1.148, 0xffffff, 0, 0.4, panels.art)
  } else if (i % 5 === 1 && w > 3.29) {
    const d = right ? -1 : 1,
      x = mid + d * 0.742
    b.box(x, 1.542, 0, 0.512, 0.151, 2.12, 0x8b6046, 0.143)
    b.box(x + d * 0.24, 1.81, 0, 0.092, 0.482, 2.108, 0x97644a, 0.151)
    for (const j of [-0.82, 0.82]) b.box(x, 1.296, j, 0.38, 0.378, 0.102, steel, 0.494)
  }
}
// Four longitudinal wooden slats on the back and five on the seat.
// The joint between the two halves is aligned with the column.
function timberBench(b, x, near) {
  const paint = 0x353d41
  const dark = 0x222526
  for (const side of [-1, 1]) {
    const z = 0.846 * side
    b.box(x + 0.019, 1.303, z, 0.311, 0.334, 0.058, paint, 0.47)
    b.box(x + 0.015, 1.126, z, 0.414, 0.053, 0.157, dark, 0.46)
    b.box(x, 1.504, z, 0.481, 0.056, 0.07, dark, 0.42)
    b.box(x + 0.238, 1.852, z, 0.054, 0.643, 0.066, paint, 0.49, 0, '', 0, 0, -0.145)
    if (near) {
      for (const dx of [-0.139, 0.139]) {
        b.pole(x + dx, 1.166, z, 0.044, 0.029, steel, 0.76)
        b.pole(x + dx, 1.152, z, 0.074, 0.009, steel, 0.71)
      }
      b.box(x - 0.038, 1.346, z, 0.076, 0.221, 0.081, 0x525759, 0.54)
      b.box(x - 0.038, 1.32, z, 0.044, 0.141, 0.084, 0x2a2e2d, 0.33)
    }
  }
  const stains = [0xd9c1a3, 0xffeac8, 0xe3d4b4, 0xf2dfcc, 0xf4ceab]
  for (let j = 0; j < 5; j++) {
    const dx = -0.219 + j * 0.102
    const y = 1.57 - 0.016 * Math.sin((Math.PI * j) / 4)
    b.box(x + dx, y, 0, 0.094, 0.072, 2.365, stains[j], 0.12, 0, 'oak')
    if (!near) continue
    for (const sign of [-1, 1]) {
      b.pole(x + dx, y + 0.0367, sign * 0.847, 0.014, 0.003, 0x5e5751, 0.79)
      b.pole(x + dx, y + 0.0371, sign * 0.847, 0.008, 0.004, 0x3d4246, 0.76)
    }
  }
  for (let j = 0; j < 4; j++) {
    const y = 1.667 + j * 0.131
    const dx = 0.17 + 0.019 * j
    b.box(x + dx, y, 0, 0.072, 0.121, 2.356, stains[4 - j], 0.137, 0, 'oak', 0, 0, -0.143)
    if (near)
      for (const sign of [-1, 1]) {
        b.pole(x + dx - 0.037, y, sign * 0.847, 0.015, 0.009, 0x555753, 0.72, 0, Math.PI / 2)
      }
  }
  for (const z of [-1.173, 0, 1.173]) {
    b.box(x - 0.011, 1.782, z, 0.374, 0.036, 0.046, paint, 0.53)
    b.box(x - 0.183, 1.682, z, 0.039, 0.177, 0.044, paint, 0.49)
    b.box(x - 0.079, 1.614, z, 0.267, 0.044, 0.048, paint, 0.51)
    b.pole(x - 0.17, 1.756, z, 0.033, 0.09, paint, 0.57, 0, 0.661)
    b.box(x - 0.005, 1.804, z, 0.345, 0.014, 0.043, 0x5a5e61, 0.617)
  }
}
function platform(b, i, location, near) {
  const { view } = b,
    { sim } = view,
    { platform: pl, z, sky } = location
  const id = location.stop
  const { edge, width, side, island } = pl
  const hall = concourse(pl, location.down, z),
    zone = hallSection(hall, z),
    stair = zone && z < hall.end
  const wall = edge + width,
    x = edge + 2.12,
    mid = edge + width * 0.5
  const appearance = stationStyle(view.data, id)
  const tone = appearance.steel
  const sign = stationSign(view, id),
    panels = wayfinding(view, id)
  const steelSkin = tone === 0x256356 || tone === 0x284438 ? 'skin1' : ''
  b.side = side
  const slab = (center, w) => {
    if (w <= 0.001) return
    b.box(center, 0.46, 0, w, 1.22, 4.045, concrete, 0.04, 0, 'mat2')
    b.box(center, 1.065, 0, w, 0.055, 4.024, 0xd9d8d3, 0.135, 0, 'mat2')
  }
  if (location.down && stair) {
    const begin = hall.center - hall.half,
      end = hall.center + hall.half
    slab(edge + begin / 2, begin)
    slab(edge + (end + width) / 2, width - end)
  } else slab(mid, width)
  b.box(edge + 0.26, 1.106, 0, 0.51, 0.033, 4.025, 0xffffff, 0.16, 0, 'tactile')
  b.box(edge, 0.9, 0, 0.05, 0.31, 4.027, 0xb4a796, 0.13)
  b.box(edge + 0.55, 1.104, 0, 0.046, 0.016, 4.03, 0xe0d4ba)
  if (island) {
    b.box(wall - 0.26, 1.106, 0, 0.51, 0.033, 4.03, 0xffffff, 0.16, 0, 'tactile')
    b.box(wall - 0.55, 1.104, 0, 0.046, 0.016, 4.03, 0xe0d4ba)
    b.box(wall - 0.01, 0.89, 0, 0.05, 0.31, 4.03, 0xb4a796, 0.13)
  }
  const far = pl.section?.far ?? Math.min(0, ...location.tracks.map((t) => side * t)) - 2.71
  const outer =
    pl.section?.outer ??
    (island ? Math.max(wall + 4.3, Math.max(0, ...location.tracks.map((t) => side * t)) + 2.8) : wall)
  for (const face of pl.section?.faces ?? []) opposite(b, location, i, face, appearance, sign, panels, near)
  if (!sky) {
    for (const sideWall of [outer, far]) {
      wallFinish(b, appearance, i, sideWall)
      if (i % 4 === 0) b.box(sideWall, 2.613, 0, 0.435, 0.5, 3.54, 0xffffff, 0, 0.32, sign)
      if (Math.abs(i) % 4 === 1 && appearance.tablet)
        b.box(sideWall, 2.42, 0, 0.39, 0.511, 3.17, 0xffffff, 0.08, 0.11, panels.mosaic)
      if (Math.abs(i) % 4 === 2) {
        b.box(sideWall, 2.314, 0, 0.352, 1.82, 1.233, 0x1b1a19, 0.66)
        b.box(sideWall, 2.314, 0, 0.377, 1.749, 1.168, 0xffffff, 0, 0.34, i % 8 === 2 ? 'poster' : panels.art)
      }
    }
    const cover = (x0, x1) => {
      if (x1 <= x0) return
      b.box((x0 + x1) * 0.5, 5.12, 0, x1 - x0, 0.29, 4.086, 0x949393, 0.065, 0, 'mat0')
      b.box((x0 + x1) * 0.5, 4.79, 0, x1 - x0, 0.3, 0.21, 0x646467, 0.48)
      b.box((x0 + x1) * 0.5, 4.62, 0, x1 - x0, 0.07, 0.33, steel, 0.5)
    }
    if (!barrel(b, appearance, i, location, far, outer, hall, zone, near)) {
      if (stair) {
        cover(far, edge + hall.center - hall.half)
        cover(edge + hall.center + hall.half, outer)
      } else cover(far, outer)
      b.box(-0.93, 4.688, 0, 0.31, 0.32, 4.08, steel, 0.39)
    }
    if (!appearance.vault) {
      const centerLines = [0, ...location.tracks].sort((a, b) => a - b)
      for (let k = 1; k < centerLines.length; k++) {
        const d = centerLines[k] - centerLines[k - 1]
        if (d > 3.55 && d < 5.6)
          column(b, side * (centerLines[k] + centerLines[k - 1]) * 0.5, 2.15, 4.89, 0.32, 0x46484a)
      }
    }
    fixtures(b, far + 1.05, 4.48, 0, 2.75)
    if (island) fixtures(b, outer - 1.13, 4.48, 0, 2.78)
    if (near)
      for (const k of [0, 1, 2])
        b.box(edge - 0.42 - k * 0.15, 4.44, 0, 0.093, 0.11, 4.061, k === 1 ? 0x826345 : 0x322e2b, 0.41)
  } else {
    if (!island) {
      b.box(wall, 1.78, 0, 0.127, 1.45, 4.073, 0x65717c, 0.22)
      b.box(wall, 2.51, 0, 0.19, 0.08, 4.052, 0x6c7273, 0.41)
      b.box(wall, 1.81, 0, 0.16, 1.46, 0.15, tone, 0.37)
    }
    const canopy = (lo, hi) => {
      if (hi < lo + 0.016) return
      b.box((lo + hi) / 2, 5.05, 0, hi - lo, 0.165, 4.096, 0x6e7577, 0.34)
      b.box((lo + hi) / 2, 4.84, 0, hi - lo, 0.27, 0.22, 0x42574c, 0.4)
    }
    if (stair && !location.down) {
      canopy(edge - 0.25, edge + hall.center - hall.half)
      canopy(edge + hall.center + hall.half, wall + 0.25)
    } else canopy(edge - 0.25, wall + 0.25)
    b.box(edge - 0.23, 4.945, 0, 0.171, 0.36, 4.089, tone, 0.33)
  }
  fixtures(b, edge + 0.73, 4.31, 0, 3.83)
  if (!zone && width > 4.4) fixtures(b, wall - 0.81, 4.295, 0, 3.69)
  if (!zone) {
    if (!appearance.vault) {
      column(b, x, 2.93, 3.74, 0.34, tone)
      b.box(x, 4.56, 0, 0.37, 0.39, 4.037, tone, 0.31)
      if (near) {
        if (steelSkin) b.box(x - 0.142, 2.91, 0, 0.016, 3.23, 0.414, 0xffffff, 0.27, 0, steelSkin)
        for (let k = 0; k < 8; k++)
          for (const side of [-1, 1])
            b.add('dot', x - 0.146, 1.464 + k * 0.416, 0.159 * side, 0.044, 0.046, 0.046, 0x878881, 0.83)
      }
    } else if (i % 6 === 1 || i % 9 === 5 || i % 6 === 4) {
      b.box(mid, 4.42, 0, width - 1.42, 0.124, 0.089, 0x666e71, 0.57)
    }
    if (i % 3 === 0) {
      b.box(edge + 0.91, 3.885, 0, 0.085, 0.449, 3.2, 0xffffff, 0, 0.46, sign)
      for (const side of [-1, 1]) b.pole(edge + 0.912, 4.229, 1.27 * side, 0.031, 0.39)
    }
    if (!appearance.vault && (i % 5 !== 2 || Math.abs(z) <= 13))
      b.box(x, 2.69, 0, 0.412, 0.204, 0.445, 0xffffff, 0, 0.443, stationSign(view, id, true))
    if (i % 6 === 1 && Math.abs(z - hall.start) > 10) {
      for (const side of [-1, 1]) b.pole(edge + width * 0.61 + side * 0.866, 4.136, 0, 0.034, 0.61)
      b.box(
        edge + width * 0.61,
        3.649,
        0,
        Math.min(width - 0.65, 2.81),
        0.43,
        0.103,
        0xffffff,
        0,
        0.5,
        panels.transfer,
      )
    }
    if ((i % 6 === 4 && Math.abs(z) > 14) || Math.abs(z - 15) < 1.9) {
      b.box(edge + 1.15, 3.637, 0, 2.19, 0.505, 0.14, 0x101216, 0.45)
      b.box(edge + 1.15, 3.638, 0, 2.1, 0.458, 0.153, 0xffffff, 0, 0.89, panels.board)
      for (const dir of [-1, 1]) b.pole(edge + 1.15 + 0.845 * dir, 4.21, 0, 0.027, 0.83, steel)
    }
    if (i % 5 === 3 && z >= -pl.pad + 1.91 && z <= pl.rear - 1.91) timberBench(b, edge + 2.8, near)
    if (i % 5 === 2 && Math.abs(z) > 13) {
      b.box(x, 2.14, 0, 0.56, 2.06, 0.29, 0x202529, 0.27)
      b.box(x, 2.203, 0, 0.504, 1.82, 0.325, 0x536368, 0.21, 0, 'skin3')
      b.box(x, 2.196, 0, 0.444, 1.76, 0.35, 0xffffff, 0, 0.58, panels.art)
    }
    if (i % 9 === 5 && i % 6 !== 1 && i % 6 !== 4) {
      for (const side of [-1, 1]) b.pole(edge + 1.17 + side * 0.828, 4.121, 0, 0.038, 0.59)
      b.box(edge + 1.17, 3.727, 0, 2.38, 0.44, 0.115, 0xffffff, 0, 0.55, panels.dir)
    }
  }
  if (z < -pl.pad + 4 || z > pl.rear - 4) {
    const sign = z < 0 ? -1 : 1
    guard(b, mid, sign * 1.918, width, 2.19)
    b.box(mid, 1.81, sign * 1.89, 0.57, 0.298, 0.036, 0xaa211c, 0.21)
  }
  b.side = 1
}
function city(b, i, location) {
  for (const side of [1, -1]) {
    const x = side > 0 ? location.hi + 3.21 : location.lo - 3.21
    if (!location.station || side !== location.platform.side || location.platform.island) {
      b.box(x - side * 0.94, -0.306, 0, 1.971, 0.225, 4.08, 0x6b665e, 0.14, 0, 'mat0')
      b.box(x, 0.829, 0, 0.07, 0.07, 4.048, steel, 0.52)
      b.box(x, 0.44, 0, 0.054, 0.05, 4.039, steel, 0.46)
      b.box(x, 0.06, 0, 0.15, 0.21, 4.02, steel, 0.4)
      b.box(x, 0.21, 0, 0.129, 1.38, 0.15, 0x384b48, 0.39)
      for (let k = 0; k < 5; k++)
        b.box(
          x - side * (0.253 + k * 0.215),
          -0.146,
          0,
          0.208,
          0.094,
          4.019,
          k % 2 ? 0x998a71 : 0x887a65,
          0.12,
          0,
          'mat0',
        )
    }
    if (i % 5 === 0 && !b.view.data.corridors) {
      const r = Math.abs(Math.sin(i * 100 + side * 19))
      const floors = 1 + Math.floor(r * 2.42)
      const height = 13.2
      const dist = (22 + 6 * Math.abs(Math.cos(i))) * side
      if (r > 0.1) {
        for (let j = 0; j < floors; j++)
          b.box(
            dist,
            j * height - 5,
            0,
            13,
            height,
            18,
            0xffffff,
            0.04,
            0.24,
            'block' + (Math.abs(i + side) % 4),
          )
        b.box(dist, floors * height - 11.36, 0, 13.34, 0.5, 18.31, steel, 0.12)
        b.box(dist, floors * height - 10.5, 0, 3, 2, 4, 0x777773, 0.37)
      }
      b.box(side * 53, 7, 0, 18, 20 + 25 * r, 20, 0xffffff, 0.03, 0.12, 'block1')
    }
    if (location.structure === 'Open Cut') b.box(x * 1.8, 1, 0, 0.4, 4, 4.02, 0xb0aaaa, 0.02, 0, 'mat0')
  }
  const level = groundLevel(location.structure)
  let start = location.station
    ? Math.min(
        location.lo - 2.1,
        location.platform.side < 0 ? -location.platform.width - location.platform.edge : -2.1,
      )
    : location.lo - 2.25
  let end = location.station
    ? Math.max(
        location.hi + 2.1,
        location.platform.side > 0 ? location.platform.width + location.platform.edge : 2.1,
      )
    : location.hi + 2.25
  const pl = location.platform
  if (location.station && pl.section) {
    start = Math.min(start, pl.side > 0 ? pl.section.far : -pl.section.outer)
    end = Math.max(end, pl.side > 0 ? pl.section.outer : -pl.section.far)
  }
  const stair = location.station && location.down ? concourse(pl, true, location.z) : null
  const opening = stair && location.z > stair.start && location.z < stair.end
  const covered = stair && hallSection(stair, location.z)
  const deck = (a, z) => {
    if (z > a) b.box((a + z) * 0.5, -0.664, 0, z - a + 0.11, 0.429, 4.107, 0x3a3835, 0.06, 0, 'mat0')
  }
  if (opening) {
    const x = (pl.edge + stair.center) * pl.side
    deck(start, x - stair.half)
    deck(x + stair.half, end)
  } else deck(start, end)
  if (level < -2) {
    for (const dir of [-1, 1]) {
      const x = dir === 1 ? end : start
      b.box(x, -0.697, 0, 0.184, 0.794, 4.16, 0x475952, 0.39)
      b.box(x, -1.07, 0, 0.47, 0.098, 4.16, 0x566459, 0.43)
      if (i % 4 === 0 && (!covered || dir !== pl.side)) {
        const support = dir === 1 ? location.hi + 1.76 : location.lo - 1.76
        column(b, support, (level - 1) * 0.5, -level - 0.98, 0.667, 0x3a514e)
        b.box(support, -1.174, 0, 0.833, 0.536, 0.921, steel, 0.35)
        b.box(support, level + 0.397, 0, 0.893, 0.847, 0.917, 0x878581, 0.18)
      }
    }
    if (!covered && i % 4 === 0)
      b.box((start + end) * 0.5, -1.17, 0, end - start + 0.32, 0.63, 0.46, 0x464e4d, 0.21)
    if (!b.view.data.corridors?.streets && !location.station) {
      for (const side of [-1, 1]) b.box(side * 0.19, level + 0.021, 0, 0.097, 0.024, 4.124, 0xf0b545, 0.03)
    }
    for (const side of [-1, 1]) {
      if (b.view.data.corridors?.streets) break
      b.box(side * 9, level + 0.042, 0, 2.344, 0.184, 4.28, 0xb0a9a4, 0.07, 0, 'mat2')
      if (i % 5 === 1 && !b.view.low) {
        b.pole(side * 8.33, level + 2.68, 0, 0.104, 5.37, 0x686562, 0.44)
        b.box(side * 7.78, level + 5.28, 0, 1.33, 0.175, 0.35, 0xc7b990, 0.4)
        b.box(side * 7.53, level + 5.19, 0, 0.66, 0.044, 0.294, 0xffe4ab, 0, 1.1)
      }
    }
  }
  if (level > 0)
    for (const dir of [-1, 1]) {
      b.box(dir * 34, level - 0.38, 0, 50, 0.53, 4.76, 0x504f4a, 0.03, 0, 'mat2')
    }
  if (level > 0 || !b.view.data.corridors?.water)
    b.box(0, Math.min(level, -0.72) - 0.52, 0, 268, 1, 5.37, 0x474a52, 0.09, 0, 'mat2')
}
export function buildWorld(view, origin) {
  const b = new Batch(view)
  const halls = new Map()
  for (let s = origin - (view.low ? 84 : 240); s <= origin + (view.low ? 152 : 400); s += 4) {
    const location = site(view, s)
    b.z = -s
    b.group = location.sky ? 2 : location.station ? 1 : 0
    const i = s / 4,
      near = view.low ? s > origin - 40 && s < origin + 103 : s > origin - 220 && s < origin + 315
    track(b, 0, near)
    for (const x of location.tracks) track(b, x, near && !view.low && Math.abs(x) < 7)
    if (location.sky) {
      if (!bridgeDeck(b, location, s + view.offset, near)) city(b, i, location)
      expressDeck(b, s + view.offset, location)
    }
    if (location.station) {
      platform(b, i, location, near)
      const hall = concourse(location.platform, location.down, location.z)
      if (Math.abs(location.z - hall.start - 10) < 35)
        halls.set(location.stop + '/' + hall.start, [location, hall])
    } else if (!location.sky) tunnel(b, i, location, near)
    if (s > view.sim.p.dist.at(-1) + 10 && s <= view.sim.p.dist.at(-1) + 14)
      b.box(0, 0.62, 0, 2, 1.18, 1, 0x9c4832, 0.3)
  }
  for (const [loc, hall] of halls.values()) {
    b.group = loc.sky ? 2 : 1
    b.side = loc.platform.side
    stairs(b, loc, wayfinding(view, loc.stop, hall.exit?.[5]), hall)
    b.side = 1
  }
  if (
    view.data.corridors &&
    (site(view, origin).sky || site(view, origin + 130).sky || site(view, origin - 115).sky)
  ) {
    const here = site(view, origin)
    buildBlocks(b, origin, bridgeGround(view, origin + view.offset, groundLevel(here.structure)))
  }
  // A low-detail city silhouette keeps the vanishing point populated on long viaducts.
  b.group = 2
  for (const side of [-1, 1]) {
    if (view.data.corridors?.towers) break
    if (!site(view, origin + side * 100).sky) continue
    b.z = -(origin + side * (view.low ? 196 : 422))
    for (let j = -7; j <= 7; j++) {
      const high = 29 + Math.sin(j * 7.44) * 26
      b.box(j * 23, high / 2 - 14, -42, 24, high, 23, 0x565c67, 0.08, 0.15, 'block1')
    }
  }
  b.draw()
  return b
}
