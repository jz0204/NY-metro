import { clamp } from '../network.js'
import { bridgePlans, cableHeight, flyover } from '../crossings.js'

export function structures(view) {
  if (view.structures) return view.structures
  const p = view.sim.p
  return (view.structures = { bridges: bridgePlans(p, view.data.corridors?.piers), overpass: flyover(p) })
}

export function bridgeGround(view, d, other) {
  let depth = -other
  for (const bridge of structures(view).bridges) {
    if (d < bridge.from - 250 || d > bridge.to + 250) continue
    const extension = Math.max(0, bridge.from - d, d - bridge.to)
    const ramp = bridge.suspension ? clamp((Math.min(d - bridge.from, bridge.to - d) + 90) / 641, 0, 1) : 1
    depth = Math.max(depth, 8 + (bridge.clearance - 8) * ramp * (1 - extension / 250))
  }
  const over = structures(view).overpass
  return over != null && view.sim.p.line === '7X' ? -depth - rise(d - over) : -depth
}

const silver = 0x728491,
  blue = 0x425e79,
  ink = 0x243747
const concrete = 0x8d8880
const roof = 0x383a3c

// A beam in a plane parallel to the rails. Draw the flange and vertical
// web separately so the edges catch the moving light through a window.
function diagonal(b, x, y, z, r, h, d, tint, face = false) {
  const len = Math.hypot(h, d)
  const angle = Math.atan2(h, d)
  b.box(x, y, z, r, r * 0.69, len + 0.015, tint, 0.437, 0, '', angle)
  if (face) {
    for (const sign of [-1, 1]) {
      const q = sign * r * 0.312
      b.box(
        x,
        y + q * Math.cos(angle),
        z + q * Math.sin(angle),
        r * 1.43,
        0.055,
        len + 0.011,
        tint,
        0.57,
        0,
        '',
        angle,
      )
    }
  }
}
function crossbar(b, x, y, z, w, h, t, col) {
  b.box(x, y, z, Math.hypot(w, h), t, t * 1.18, col, 0.419, 0, '', 0, 0, Math.atan2(h, w))
}

function roadway(b, i, x, y, width, lanes, street, near) {
  const lane = width / lanes
  b.box(x, y - 0.284, 0, width, 0.57, 4.12, roof, 0.094)
  for (const edge of [-1, 1]) {
    const pos = x + edge * (width / 2 - 0.182)
    b.box(pos, y + 0.287, 0, 0.348, 0.61, 4.14, 0xa09b8a, 0.12)
    b.box(pos, y + 0.812, 0, 0.142, 0.117, 4.087, silver, 0.51)
    b.box(pos, y + 0.617, 0, 0.11, 0.5, 0.172, silver, 0.441)
  }
  if (!near) return
  if (i % 2 === 0)
    for (let j = 1; j < lanes; j++)
      b.box(x - width * 0.5 + lane * j, y + 0.012, 0, 0.115, 0.018, 2.702, 0xe3dac2, 0.14)
  if (!street || i % 3 !== 0) return
  const n = Math.abs(Math.floor(i * 71 + x * 113))
  const px = x - width * 0.5 + lane * (0.5 + (n % lanes))
  const colors = [0x272c36, 0xb9bec1, 0x3d556a, 0xe09410, 0x4e4d53, 0x7e2528, 0xfcfbf1, 0x303039]
  b.box(px, y + 0.606, 0, 1.83, 0.892, 4.434, colors[n % 8], 0.493)
  b.box(px, y + 1.262, 0, 1.69, 0.617, 2.81, 0x192631, 0.5)
  b.box(px, y + 1.514, 0, 1.659, 0.124, 2.531, colors[n % 8], 0.498)
  for (const sign of [1, -1]) {
    b.box(px + sign * 0.61, y + 0.702, 2.226, 0.281, 0.125, 0.034, 0xdf3222, 0.058, 0.94)
    b.box(px + sign * 0.608, y + 0.715, -2.226, 0.336, 0.115, 0.026, 0xfff1c4, 0.065, 1.13)
    b.box(px + sign * 0.742, y + 0.254, 0, 0.218, 0.212, 3.78, 0x1b1b1e, 0.166)
  }
}
function hangingCable(b, crossing, u, side, will, near) {
  const x = crossing.centre
  const top = cableHeight(crossing, u)
  if (top === null) return
  const y0 = cableHeight(crossing, u - 2) ?? top
  const y1 = cableHeight(crossing, u + 2) ?? top
  const angle = Math.atan2(-4, y1 - y0)
  for (const radius of will ? [5.28, 15.27] : [5.47, 14.341]) {
    const px = x + side * radius
    const tint = will ? 0x686f77 : 0x425d74
    b.pole(px, (y0 + y1) * 0.5, 0, 0.542, Math.hypot(y1 - y0, 4) + 0.046, tint, 0.4, angle)
    if (Math.floor(u / 4) % 2 === 0 && top > 8.25) {
      const base = will ? 5.75 : 6.04
      for (const axis of near ? [-0.086, 0.086] : [0])
        b.pole(px + axis, (top + base) * 0.5, 0, 0.061, top - base, 0x637581, 0.534)
      b.pole(px, top, 0, 0.63, 0.38, 0x4d5b66, 0.53, angle)
      b.box(px, base, 0, 0.28, 0.306, 0.223, silver, 0.42)
    }
  }
}
function suspensionTower(b, info, z, will) {
  const { centre: x, height: h, clearance } = info
  const radius = will ? 16.78 : 14.87
  const col = will ? 0x626b72 : 0x475f75
  b.box(x, -clearance * 0.5 - 1.18, z, 2 * radius + 6.15, clearance - 1.04, 8.512, 0x726d63, 0.136, 0, 'mat0')
  b.box(x, -2.358, z, 2 * radius + 6.99, 1.412, 9, concrete, 0.18)
  b.box(x, -1.721, z, 2 * radius + 7.26, 0.49, 9.34, concrete, 0.23)
  for (const side of [-1, 1]) {
    const cx = x + side * radius
    for (const d of [-1, 1]) {
      b.box(cx, h / 2, z + d * 1.924, 2.126, h + 3.03, 1.784, col, 0.44)
      for (const f of [-1, 1]) b.box(cx + 0.96 * f, h / 2, z + d * 1.96, 0.291, h + 3.18, 2.174, silver, 0.47)
    }
    for (let k = 0; k < 10; k++) {
      const y = (k * h) / 10
      b.box(cx, y, z, 2.706, 0.526, 6.14, col, 0.43)
      diagonal(b, cx, y + h / 20, z, 0.6, ((k % 2 ? 1 : -1) * h) / 10, 4.558, silver)
    }
    b.box(cx, h + 0.842, z, 3.674, 1.692, 6.76, col, 0.411)
    b.box(cx, h + 1.96, z, 4.104, 0.52, 7.23, silver, 0.53)
    if (!will) {
      b.pole(cx, h + 2.803, z, 3.19, 1.55, blue, 0.457)
      b.pole(cx, h + 3.847, z, 1.621, 0.692, silver, 0.38)
      b.pole(cx, h + 4.893, z, 0.428, 2.33, ink, 0.38)
    }
    b.add('dot', cx, h + 6.134, z, 0.476, 0.476, 0.476, 0xff2017, 0.2, 1.56)
  }
  const levels = will ? [7.1, 23, 37, h - 1.421] : [9.06, 24.5, 40.2, h - 0.716]
  for (const y of levels) {
    b.box(x, y, z, 2 * radius, 1.123, 3.01, col, 0.47)
    for (const sign of [-1, 1]) b.box(x, y + sign * 0.49, z, 2 * radius, 0.247, 3.56, blue, 0.456)
  }
  for (let i = 0; i < levels.length - 1; i++) {
    const gap = levels[i + 1] - levels[i]
    for (const side of [-1, 1]) {
      if (will || i > 0)
        crossbar(b, x + side * radius * 0.5, levels[i] + gap / 2, z, side * radius, gap, 0.798, col)
      crossbar(b, x + side * radius * 0.5, levels[i] + gap / 2, z, side * radius, -gap, 0.884, col)
    }
  }
}

function suspension(b, info, u, near) {
  const will = info.type === 'williamsburg'
  const x = info.centre
  const frame = will ? 0x9f3345 : blue,
    edge = will ? 0x733041 : 0x344f65
  const i = Math.floor(u / 4)
  const h = will ? 6.85 : 5.85
  // Williamsburg carries a pair between trusses. The Manhattan Bridge
  // has two pairs flanking the lower roadway, under the upper carriageways.
  const width = will ? 4.512 : 12.121
  const inner = will ? 4.512 : 2.315
  b.box(x, -0.783, 0, 2 * width + 1.812, 0.651, 4.13, ink, 0.333)
  if (!will) roadway(b, i, x, -0.514, 4.19, 2, true, near)
  for (const side of [-1, 1]) {
    const px = x + width * side
    if (will) {
      roadway(b, i, x + side * 10.693, -0.354, 11.45, 4, true, near)
      for (const rad of [5.28, 15.27]) {
        b.box(x + side * rad, 5.739, 0, 0.469, 0.521, 4.13, frame, 0.451)
        b.box(x + side * rad, 5.461, 0, 0.635, 0.08, 4.131, edge, 0.486)
      }
      if (i % 2 === 0) {
        b.box(x + side * 15.626, 2.579, 0, 0.241, 6.189, 0.332, edge, 0.452)
        b.box(x + side * 10.097, 5.767, 0, 11.475, 0.39, 0.376, frame, 0.498)
        diagonal(b, x + side * 15.626, 2.64, -2, 0.188, i % 4 === 0 ? 5.893 : -5.893, 8.121, frame)
      }
    } else {
      roadway(b, i, x + side * 7.82, 5.429, 8.32, 2, false, near)
      b.box(x + side * inner, 2.038, 0, 0.16, 5.602, 0.228, blue, 0.42)
      if (i % 2 === 0) diagonal(b, x + side * inner, 2.125, 2, 0.172, i % 4 === 0 ? 5.27 : -5.27, 8.03, edge)
      b.box(x + side * 14.341, 6.03, 0, 0.528, 0.42, 4.145, blue, 0.394)
      b.box(x + side * 5.47, 6.03, 0, 0.395, 0.37, 4.104, blue, 0.398)
      b.box(x + side * 7.324, 4.584, 0, 10.215, 0.398, 0.354, ink, 0.456)
      b.box(x + side * 7.324, 4.361, 0, 10.226, 0.057, 0.512, blue, 0.532)
      if (i % 2 === 0) crossbar(b, x + side * 13.235, 5.472, 0, 2.692, side * 1.15, 0.391, blue)
    }
    b.box(px, 0, 0, 0.392, 0.632, 4.081, frame, 0.429)
    b.box(px, h, 0, 0.417, 0.608, 4.15, frame, 0.461)
    for (const level of [-0.296, 0.281, h - 0.276, h + 0.274])
      b.box(px, level, 0, 0.7, 0.071, 4.131, edge, 0.529)
    b.box(px, 1.064, 0, 0.081, 0.077, 4.15, silver, 0.48)
    b.box(px, 0.682, 0, 0.081, 0.056, 4.15, silver, 0.48)
    if (i % 2 === 0) {
      const high = near && !b.view.low
      b.box(px, h / 2, 2, 0.222, h - 0.39, 0.396, edge, 0.449)
      for (const dz of [-0.19, 0.19]) b.box(px, h / 2, 2 + dz, 0.566, h - 0.32, 0.057, frame, 0.537)
      diagonal(b, px, h / 2, -2, 0.312, i % 4 === 0 ? h : -h, 8.1, frame, high)
      b.box(px, h - 0.2, 2, 0.401, 0.457, 1.173, frame, 0.46)
      if (high) {
        for (const level of [0.356, 1.07, h - 1, h - 0.31]) {
          b.box(px - side * 0.197, level, 2, 0.152, 0.537, 0.719, frame, 0.41)
          for (const d of [-0.278, 0, 0.281])
            b.box(px - side * 0.285, level, 2 + d, 0.052, 0.071, 0.066, silver, 0.613)
        }
      }
      if (((i % 8) + 8) % 8 === 0) {
        b.pole(x + side * (will ? 16.46 : 12.535), will ? 4.13 : 9.213, 2, 0.143, 8.32, ink, 0.44)
        b.box(px - side * 0.625, h - 0.65, 2, 1.312, 0.137, 0.227, ink, 0.405)
        b.box(px - side * 1.121, h - 0.73, 2, 0.379, 0.119, 0.735, 0xffedc8, 0.24, 1.376)
      }
    }
    hangingCable(b, info, u, side, will, near)
  }
  if (i % 2 === 0) {
    b.box(x, h + 0.047, 2, 2 * (will ? width : 14.45), 0.412, 0.338, edge, 0.432)
    b.box(x, h - 0.17, 2, 2 * (will ? width : 14.45), 0.08, 0.562, frame, 0.501)
    for (const side of [-1, 1])
      crossbar(b, x + side * (inner - 0.71), h - 0.618, 2, 1.414, side * 1.331, 0.24, edge)
  }
  for (const pier of [info.a, info.b]) if (Math.abs(u - pier) < 2) suspensionTower(b, info, u - pier, will)
  if (Math.abs(u - (info.a + info.b) / 2) > (info.b - info.a) / 2 + 102 && i % 11 === 0) {
    b.box(x, -1.64, 0, 2 * width + 4.18, 1.716, 1.82, ink, 0.378)
    for (const side of [-1, 1]) b.box(x + side * width, -24, 0, 2.469, 46, 2.683, concrete, 0.206)
  }
}

function liftSpan(b, info, u, near) {
  const { centre: x, type, height, clearance } = info
  const swing = type === 'swing'
  const width = swing ? 5.73 : 6.87
  const h = swing ? height : 6.21
  const i = Math.floor(u / 4)
  const color = swing ? 0x45565d : 0x597363
  b.box(x, -0.783, 0, 2 * width + 0.32, 0.705, 4.19, ink, 0.365)
  if (!swing) roadway(b, i, x, -6.413, 13.53, 4, true, near)
  for (const side of [-1, 1]) {
    const px = x + width * side
    b.box(px, h * 0.5, 0, 0.227, h, 0.303, color, 0.432)
    b.box(px, h, 0, 0.44, 0.428, 4.129, color, 0.368)
    b.box(px, 0.192, 0, 0.342, 0.351, 4.153, color, 0.38)
    b.box(px, 1.054, 0, 0.08, 0.132, 4.18, silver, 0.484)
    diagonal(b, px, h * 0.5, 0, 0.249, i % 2 ? h : -h, 4.05, color, near && !b.view.low)
  }
  b.box(x, h, 0, 2 * width, 0.31, 0.241, color, 0.39)
  if (swing) {
    if (Math.abs(info.a - u) < 2) {
      b.pole(x, -clearance / 2, u - info.a, 13.472, clearance - 1.282, 0x776e60, 0.182)
      b.pole(x, -1.021, u - info.a, 12.45, 0.688, ink, 0.44)
      b.box(x, h + 1.5, u - info.a, 3.19, 2.65, 4.2, 0x635d53, 0.178)
      b.box(x, h + 2.87, u - info.a, 3.617, 0.253, 4.582, ink, 0.333)
      b.box(x, h + 1.86, u - info.a, 3.264, 0.91, 4.301, 0xffcd7d, 0.29, 0.474)
    }
    return
  }
  for (const marker of [info.a, info.b]) {
    if (Math.abs(marker - u) >= 2) continue
    const z = u - marker
    b.box(x, height, z, 2 * width + 5.31, 3.56, 4.62, 0x435848, 0.41)
    b.box(x, height - 2.2, z, 2 * width + 5.928, 1, 5.423, color, 0.472)
    for (const side of [-1, 1]) {
      const px = x + side * (width + 1.205)
      b.box(px, height * 0.5 - 3, z, 1.741, height + 7, 3.49, color, 0.437)
      for (let k = -1; k <= 6; k++) {
        diagonal(b, px + side * 0.93, 4 + 7 * k, z, 0.241, k % 2 ? 7 : -7, 3.41, silver)
        b.box(px, height * 0.5, z + (k - 3) * 0.104, 0.076, height, 0.067, ink, 0.391)
      }
      b.box(px, -10.54, z, 3.148, 12.24, 5.119, 0x887f77, 0.181)
      b.box(px, height + 1.856, z, 1.978, 0.314, 2.527, ink, 0.337)
    }
  }
}

export function bridgeDeck(b, location, u, near) {
  const { bridges } = structures(b.view)
  for (const info of bridges) {
    if (u < info.from - (info.type === 'lift' ? 10 : 0) || u > info.to + (info.type === 'lift' ? 10 : 0))
      continue
    if (info.suspension) suspension(b, info, u, near)
    else if (info.type !== 'arch') liftSpan(b, info, u, near)
    else {
      const middle = (info.from + info.to) * 0.5
      const h = clamp(Math.abs(u - middle) / 56, 0, 1)
      for (const side of [-1, 1]) {
        const x = info.centre + side * 5.223
        b.box(x, -1.18, 0, 0.411, 1.16, 4.12, 0x4d574b, 0.38)
        if (h < 1) {
          const depth = 1.94 + 10.88 * h * h
          b.box(x, -depth * 0.5, 0, 0.232, depth, 0.27, 0x46584e, 0.4)
          diagonal(b, x, -depth, 0, 0.61, -1.55 * h * Math.sign(u - middle), 4.12, 0x4b5446, true)
        }
      }
      return h < 1
    }
    return true
  }
  return false
}

function rise(delta) {
  const t = clamp((387 - Math.abs(delta)) / 214, 0, 1)
  return t * t * (3 - 2 * t) * 5.836
}

// The local station is sandwiched under the elevated express track. Build
// the web, stringers and columns for that track separately from the two
// parallel yard leads below it.
export function expressDeck(b, u, location) {
  const middle = structures(b.view).overpass
  if (middle == null || Math.abs(u - middle) > 367) return
  const delta = u - middle
  const high = location.facility?.track === 'M'
  const y = rise(delta)
  const side = high ? 0 : -6.615
  if (high || y < 0.31) return
  const color = 0x344d48
  const angle = Math.atan2(rise(delta + 2) - rise(delta - 2), 4)
  b.box(side, y - 0.532, 0, 3.699, 0.53, 4.12, color, 0.288, 0, '', angle)
  for (const sign of [-1, 1]) {
    b.box(side + sign * 0.72, y - 0.062, 0, 0.115, 0.159, 4.08, silver, 0.596, 0, '', angle)
    b.box(side + sign * 1.68, y - 0.69, 0, 0.236, 0.975, 4.124, 0x384944, 0.453, 0, '', angle)
    b.box(side + sign * 1.69, y - 1.207, 0, 0.378, 0.134, 4.136, 0x536255, 0.498, 0, '', angle)
    b.box(side + sign * 1.79, y + 0.727, 0, 0.068, 0.091, 4.102, color, 0.5, 0, '', angle)
    b.box(side + sign * 1.79, y + 0.19, 0, 0.095, 1.366, 0.109, color, 0.44)
  }
  if (Math.floor(u / 4) % 4 === 0 && y > 1.5) {
    b.box(side, (y - 1.1) / 2, 0, 0.425, y - 1, 0.552, color, 0.371)
    b.box(side, y - 1.211, 0, 3.918, 0.405, 0.54, color, 0.457)
    for (const sign of [-1, 1]) b.box(side, (y - 1.1) / 2, sign * 0.293, 0.674, y - 1, 0.079, 0x3c554e, 0.381)
  }
}
