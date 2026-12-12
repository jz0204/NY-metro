import { Shape, Path, ExtrudeGeometry } from 'three'

// Fabricated nose panels. The windshield apertures go through both layers
// of the face and the formed seal. Profiles are in metres above the rail.
const width = 3.04,
  height = 2.68,
  centre = 2.312
function shield(side, inset = 0) {
  const p = new Path()
  const i = 0.496 + inset,
    o = 1.353 - inset,
    t = 3.35 - inset,
    b = 1.94 + inset
  const x = (u) => (side * u) / width,
    y = (u) => (u - centre) / height
  p.moveTo(x(i + 0.085), y(b))
  p.quadraticCurveTo(x(i), y(b), x(i), y(b + 0.102))
  p.lineTo(x(i), y(t - 0.102))
  p.quadraticCurveTo(x(i), y(t + 0.009), x(i + 0.134), y(t - 0.016))
  p.quadraticCurveTo(x(1.038), y(t - 0.071), x(o - 0.102), y(t - 0.211))
  p.quadraticCurveTo(x(o), y(t - 0.265), x(o), y(t - 0.363))
  p.lineTo(x(o), y(b + 0.431))
  p.quadraticCurveTo(x(o), y(b + 0.38), x(o - 0.052), y(b + 0.329))
  p.lineTo(x(o - 0.321), y(b + 0.069))
  p.quadraticCurveTo(x(o - 0.386), y(b), x(o - 0.472), y(b))
  p.closePath()
  return p
}
function panel(layer) {
  const s = new Shape()
  const blue = layer === 1
  if (layer > 1) {
    return [-1, 1].map((side) => {
      const outer = shield(side, -0.022)
      const frame = new Shape()
      frame.curves = outer.curves
      frame.holes.push(shield(side, 0.042))
      return frame
    })
  }
  const x = (u) => u / width,
    y = (u) => (u - centre) / height
  const upper = blue ? 3.515 : 3.613
  const lo = blue ? 1.095 : 1.067,
    edge = blue ? 1.414 : 1.504
  const foot = blue ? 0.512 : edge - 0.058
  s.moveTo(x(-foot), y(lo))
  s.lineTo(x(foot), y(lo))
  if (blue) s.lineTo(x(edge), y(2.025))
  else s.quadraticCurveTo(x(edge), y(lo), x(edge), y(lo + 0.067))
  s.lineTo(x(edge), y(upper - 0.478))
  s.quadraticCurveTo(x(edge), y(upper - 0.37), x(edge - 0.123), y(upper - 0.309))
  s.bezierCurveTo(x(0.931), y(upper - 0.09), x(0.556), y(upper), 0, y(upper))
  s.bezierCurveTo(x(-0.556), y(upper), x(-0.931), y(upper - 0.09), x(-edge + 0.123), y(upper - 0.309))
  s.quadraticCurveTo(x(-edge), y(upper - 0.37), x(-edge), y(upper - 0.478))
  s.lineTo(x(-edge), y(blue ? 2.025 : lo + 0.067))
  if (!blue) s.quadraticCurveTo(x(-edge), y(lo), x(-foot), y(lo))
  s.closePath()
  for (const side of [-1, 1]) s.holes.push(shield(side))
  return s
}
function sculpt(layer) {
  const geo = new ExtrudeGeometry(panel(layer), {
    steps: 1,
    depth: 1,
    curveSegments: 5,
    bevelEnabled: true,
    bevelThickness: 0.091,
    bevelSize: 0.003,
    bevelSegments: 2,
  })
  geo.translate(0, 0, -0.5)
  return geo
}
export const r211Shapes = { mask: sculpt(0), bonnet: sculpt(1), gasket: sculpt(2) }

const rubber = 0x14191e,
  trim = 0x6d7378,
  blue = 0x153d86
export function r211Face(b, w) {
  b.group = 4
  const rear = b.reverse
  b.add('mask', 0, centre, 0.008, width, height, 0.224, 0xe2e5e5, 0.25)
  b.add('bonnet', 0, centre, -0.134, width, height, 0.033, blue, 0.21)
  b.add('gasket', 0, centre, -0.136, width, height, 0.078, 0x141b22, 0.27)
  // Bumper and coupler head.
  b.box(0, 0.968, -0.072, 2.935, 0.197, 0.268, 0x24272a, 0.36)
  for (let j = 0; j < 3; j++)
    b.box(0, 0.931 + j * 0.058, -0.207, 2.892, 0.029, 0.053, j === 1 ? 0xc3c6bd : 0x6a6c69, 0.58)
  b.box(0, 0.705, -0.083, 0.38, 0.288, 0.79, 0x393d43, 0.49)
  b.box(0, 0.729, -0.506, 0.478, 0.248, 0.186, 0x73787c, 0.49)
  b.round(0, 0.74, -0.612, 0.346, 0.164, 0.082, 0x202328, 0.28)
  b.box(0, 0.55, -0.338, 0.331, 0.072, 0.489, 0x303238, 0.62)
  for (const side of [-1, 1]) {
    const x = side * 0.925
    // The bullet is behind the non-driving screen. The other side stays clear.
    if (side < 0) {
      b.box(x, 2.656, 0.087, 0.897, 1.457, 0.052, 0x0e141b, 0.24)
      b.box(x, 2.694, 0.049, 0.633, 0.645, 0.029, 0x14191c, 0.27)
      b.box(x, 2.695, 0.028, 0.548, 0.548, 0.018, 0xffffff, 0, 0.995, 'disc')
    }
    b.add('plane', x, 2.641, -0.069, 0.913, 1.511, 1, 0xffffff, 0.027, 0, 'glass')
    b.box(side * 1.489, 2.307, 0.124, 0.051, 1.831, 0.109, trim, 0.61)
    // Six LED optics in a diagonal recess, with a separate tail lamp.
    const slant = side * 0.807
    b.round(side * 1.084, 1.628, -0.149, 0.951, 0.19, 0.064, 0x343d48, 0.52, 0, '', 0, 0, slant)
    b.round(side * 1.084, 1.628, -0.176, 0.914, 0.147, 0.041, 0x0b1017, 0.21, 0, '', 0, 0, slant)
    for (let j = 0; j < 7; j++) {
      const a = j * 0.059 - 0.313
      const u = side * (1.084 + a * 0.691),
        v = 1.628 + a * 0.721
      b.disc(u, v, -0.198, 0.063, trim, 0, 0.69, 0.017)
      b.disc(u, v, -0.21, 0.044, rear ? 0x333335 : 0xfff3cd, rear ? 0 : 1.31, 0.03, 0.012)
    }
    b.disc(side * 1.271, 1.823, -0.203, 0.113, 0x363338, 0, 0.68)
    b.disc(side * 1.271, 1.823, -0.215, 0.08, rear ? 0xff2818 : 0x531512, rear ? 1.21 : 0, 0.33)
    if (!rear)
      b.add('plane', side * 1.017, 1.558, -0.283, 0.811, 0.811, 1, 0xc0b192, 0, 1, 'halo', 0, Math.PI)
    b.round(side * 1.188, 1.144, -0.142, 0.473, 0.101, 0.063, 0x424549, 0.52)
    b.box(side * 1.188, 1.124, -0.183, 0.381, 0.026, 0.012, 0x888988, 0.66)
    b.disc(side * 1.476, 1.54, -0.124, 0.039, trim, 0, 0.74)
    for (const y of [1.526, 1.742, 2.433, 2.746, 2.994])
      b.disc(side * 1.451, y, -0.127, 0.018, 0x575b5b, 0, 0.87)
    // The outside of the end vestibule. Stainless side doors meet a blue wrap.
    b.box(side * (w + 0.002), 1.617, 0.821, 0.018, 0.969, 1.485, blue, 0.305)
    b.box(side * (w + 0.004), 3.077, 0.821, 0.018, 0.449, 1.485, blue, 0.365)
    b.box(side * (w + 0.011), 2.162, 1.542, 0.024, 2.105, 0.049, 0xffcb25, 0.38, 0, '', -0.037)
    b.box(side * (w + 0.012), 2.114, 0.229, 0.021, 1.839, 0.09, blue, 0.295)
    b.pole(side * (w + 0.037), 2.239, 0.314, 0.028, 1.07, trim, 0.84)
    for (const y of [1.712, 2.762])
      b.pole(side * (w + 0.013), y, 0.314, 0.045, 0.089, trim, 0.72, 0, Math.PI * 0.5)
    b.disc(x, 2.113, -0.205, 0.055, 0x252628, 0, 0.67)
    if (!b.visitor && !rear && side > 0) b.slide = 3
    b.box(x + side * 0.144, 2.563, -0.223, 0.02, 1.093, 0.022, rubber, 0.24, 0, '', 0, 0, -side * 0.16)
    b.box(x + side * 0.085, 2.355, -0.237, 0.018, 0.561, 0.017, 0x343b41, 0.62, 0, '', 0, 0, -side * 0.383)
    b.disc(x + side * 0.164, 2.575, -0.248, 0.047, rubber, 0, 0.51)
    b.slide = 0
  }
  // Recessed end door and three crossed stays.
  b.round(0, 2.116, -0.164, 0.843, 2.014, 0.093, 0x101e3c, 0.32)
  b.round(0, 2.118, -0.196, 0.767, 1.973, 0.056, blue, 0.216)
  b.round(0, 2.603, -0.227, 0.578, 0.912, 0.048, rubber, 0.28)
  b.round(0, 2.607, -0.247, 0.515, 0.819, 0.041, 0x121920, 0.31)
  b.add('plane', 0, 2.607, -0.277, 0.484, 0.801, 1, 0xffffff, 0.139, 0, 'glass')
  b.box(-0.257, 2.011, -0.243, 0.04, 0.104, 0.033, 0x3b4048, 0.38)
  b.box(-0.201, 2.023, -0.266, 0.164, 0.03, 0.036, trim, 0.93)
  for (const side of [-1, 1]) {
    b.pole(side * 0.445, 2.115, -0.242, 0.029, 1.447, trim, 1.04)
    for (let i = 0; i < 3; i++) {
      const y = 1.728 + i * 0.371
      b.box(side * 0.458, y, -0.249, 0.114, 0.06, 0.149, 0x343b40, 0.67)
      b.pole(side * 0.226, y - 0.151, -0.331, 0.033, 0.562, 0x22282c, 0.43, 0, -side * 0.981)
      b.pole(side * 0.393, y - 0.042, -0.332, 0.044, 0.131, 0x8f9395, 0.7, 0, -side * 0.981)
    }
    for (const y of [1.285, 2.29, 3.026]) b.box(0.388 * side, y, -0.23, 0.061, 0.126, 0.074, 0x283550, 0.53)
  }
  for (const y of [1.421, 1.792, 2.163]) b.disc(0, y, -0.335, 0.055, 0x54575c, 0, 0.64, 0.063)
  b.box(0, 1.317, -0.248, 0.176, 0.176, 0.019, 0xffffff, 0, 0.28, 'logo')
  b.round(0, 3.283, -0.17, 0.817, 0.249, 0.043, 0x354768, 0.46)
  b.round(0, 3.283, -0.188, 0.79, 0.224, 0.035, rubber, 0.26)
  b.box(0, 3.284, -0.216, 0.736, 0.193, 0.025, 0xffffff, 0, 0.884, 'terminus')
}

// Small aggregate chips in the nonslip sheet floor. Generate one repeating
// tile per scene in the same colour space as the other painted textures.
export function blueFloor(c, w, h) {
  let seed = 211
  const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const pixels = c.createImageData(w, h)
  const a = pixels.data
  for (let i = 0; i < a.length; i += 4) {
    const m = (rng() - 0.5) * 34
    a[i] = 25 + m
    a[i + 1] = 41 + m
    a[i + 2] = 81 + m
    a[i + 3] = 255
  }
  const chips = [
    [23, 63, 141],
    [22, 20, 38],
    [55, 73, 138],
    [68, 108, 189],
    [100, 119, 167],
    [23, 59, 151],
    [250, 165, 36],
    [31, 30, 51],
    [34, 72, 147],
    [105, 102, 89],
    [194, 202, 204],
  ]
  for (let i = 0; i < 39600; i++) {
    const x = rng() * w,
      y = rng() * h,
      r = 0.58 + 1.91 * rng()
    const [red, green, blue] = chips[Math.floor(rng() * chips.length)]
    for (let j = Math.floor(y - r); j <= y + r; j++)
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        if ((j - y) ** 2 + (k - x) ** 2 > r * r * (0.44 + 0.67 * rng())) continue
        const p = 4 * (((j + h) % h) * w + ((k + w) % w))
        a[p] = red
        a[p + 1] = green
        a[p + 2] = blue
      }
  }
  c.putImageData(pixels, 0, 0)
}
export function doorwayLabels(paint) {
  const safety = '#ffbe20',
    ink = '#1f2028'
  const stripes = (c, y, h) => {
    c.fillStyle = ink
    c.fillRect(0, y, 1024, h)
    c.fillStyle = safety
    for (let x = -160; x < 1150; x += 85) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 41, y)
      c.lineTo(x + 41 + h * 0.79, y + h)
      c.lineTo(x + h * 0.79, y + h)
      c.closePath()
      c.fill()
    }
  }
  paint('stripeBar', 1024, 89, (c, w, h) => stripes(c, 0, h))
  paint('watchStep', 1024, 324, (c, w, h) => {
    c.fillStyle = safety
    c.fillRect(0, 0, w, h)
    stripes(c, 0, 41)
    stripes(c, h - 41, 41)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = 'bold 146px Arial'
    c.fillText('CAUTION', 512, 172)
    c.font = 'bold 83px Arial'
    c.fillText('Watch your step', 512, 253)
  })
  paint('threshold', 1024, 285, (c, w, h) => {
    c.fillStyle = safety
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 9465; i++) {
      c.fillStyle = ['#e69a2b', '#fcdf74', '#fef0ae', '#9b8132'][i % 4]
      c.fillRect((i * 21.99 + 13 * Math.sin(i)) % w, (i * 61.733) % h, 1 + (i % 4), 2 + (i % 2))
    }
    c.lineWidth = 29
    c.lineJoin = 'miter'
    c.strokeStyle = '#142649'
    for (const sign of [-1, 0, 1]) {
      c.save()
      c.translate(512 + sign * 373, 141)
      c.rotate(sign * 0.68)
      c.beginPath()
      c.moveTo(0, 107)
      c.lineTo(0, -98)
      c.moveTo(-84, -5)
      c.lineTo(0, -94)
      c.lineTo(84, -5)
      c.stroke()
      c.restore()
    }
  })
}

// The jamb LEDs form an unbroken sightline at the two edges of a doorway.
// Lighting code switches them with the door panel at this particular side.
export function doorLamps(b, w, side, z) {
  b.box(
    side * (w - 0.357),
    1.1784,
    z,
    1.298,
    0.004,
    0.358,
    0xffffff,
    0.119,
    0.03,
    'threshold',
    0,
    -side * Math.PI * 0.5,
  )
  for (const d of [-1, 1]) {
    const x = side * (w - 0.198),
      at = z + 0.691 * d
    b.box(x, 2.366, at, 0.028, 1.215, 0.055, 0x1b2528, 0.36)
    for (let i = 0; i < 7; i++) {
      b.box(x - side * 0.015, 1.856 + i * 0.171, at, 0.014, 0.139, 0.034, 0x1cfa75, 0.215, -11)
      b.box(x, 1.856 + i * 0.171, at - d * 0.023, 0.033, 0.139, 0.013, 0x1cfa75, 0.215, -11)
    }
  }
}
