import { Shape, Path, ExtrudeGeometry } from 'three'
import { r211Face } from './r211.js'

// End profiles for the older stainless equipment, the IRT New Technology
// trains and the B Division black-face cars. The sight line from the cab
// crosses a cutout in each layer rather than a painted front window.
const steel = 0xbec1c2,
  bright = 0xe1e3e3,
  dark = 0x16181c
const mid = 2.297,
  height = 2.604
const y = (v) => (v - mid) / height
const modern = (m) => /^R(14|16|17|18)/.test(m)
function windscreen(w, side, margin = 0) {
  const l = (0.491 + margin) / (2 * w),
    r = (w - 0.166 - margin) / (2 * w)
  const b = y(2.049 + margin),
    t = y(3.096 - margin)
  const x = (u) => u * side
  const shape = new Path()
  shape.moveTo(x(l + 0.027), b)
  shape.lineTo(x(r - 0.028), b)
  shape.quadraticCurveTo(x(r), b, x(r), b + 0.033)
  shape.lineTo(x(r), t - 0.035)
  shape.quadraticCurveTo(x(r), t, x(r - 0.029), t)
  shape.lineTo(x(l + 0.031), t)
  shape.quadraticCurveTo(x(l), t, x(l), t - 0.035)
  shape.lineTo(x(l), b + 0.033)
  shape.quadraticCurveTo(x(l), b, x(l + 0.027), b)
  return shape
}
function shell(w, panel) {
  const q = new Shape()
  const letter = panel === 'irt',
    bmt = panel === 'ind'
  const top = y(panel ? 3.544 : 3.596),
    ledge = y(panel ? 3.16 : 3.171)
  const edge = panel ? 0.471 : 0.491
  const offset = panel ? 0.38 : 0.425
  const lower = letter ? y(1.973) : y(1.056)
  if (bmt) {
    q.moveTo(-edge, y(1.65))
    q.quadraticCurveTo(-edge, y(1.527), -0.422, y(1.507))
    q.lineTo(-0.21, y(1.323))
    q.quadraticCurveTo(-0.151, y(1.309), -0.151, y(1.409))
    q.lineTo(0.151, y(1.409))
    q.quadraticCurveTo(0.151, y(1.309), 0.21, y(1.323))
    q.lineTo(0.422, y(1.507))
    q.quadraticCurveTo(edge, y(1.527), edge, y(1.65))
  } else {
    q.moveTo(-edge, lower + 0.043)
    q.quadraticCurveTo(-edge, lower, -edge + 0.036, lower)
    q.lineTo(edge - 0.036, lower)
    q.quadraticCurveTo(edge, lower, edge, lower + 0.043)
  }
  q.lineTo(edge, ledge)
  q.bezierCurveTo(edge, y(3.371), offset, top, 0.029, top)
  q.lineTo(-0.029, top)
  q.bezierCurveTo(-offset, top, -edge, y(3.371), -edge, ledge)
  q.closePath()
  for (const side of [-1, 1]) q.holes.push(windscreen(w, side))
  return new ExtrudeGeometry(q, {
    steps: 1,
    depth: 1,
    curveSegments: 8,
    bevelSize: 0.004,
    bevelThickness: 0.095,
    bevelSegments: 2,
  }).translate(0, 0, -0.5)
}

export const endShapes = {
  faceA: shell(1.32),
  faceB: shell(1.52),
  upperA: shell(1.32, 'irt'),
  upperB: shell(1.52, 'ind'),
}

function optic(b, x, h, d, marker) {
  const active = marker === !!b.reverse
  const lamp = marker ? 0xff210f : 0xffeab4
  b.disc(x, h, -0.177, d, 0x252426, 0, 0.46, 0.087)
  b.disc(x, h, -0.22, d * 0.919, 0xb6b4ac, 0, 0.81, 0.024)
  b.disc(x, h, -0.237, d * 0.756, 0x373838, 0, 0.42, 0.017)
  b.disc(
    x,
    h,
    -0.249,
    d * 0.628,
    active ? lamp : marker ? 0x641a12 : 0x727575,
    active ? (marker ? 1.19 : 1.52) : 0,
    0.309,
    0.011,
  )
  if (!b.visitor) {
    for (let j = 0; j < 6; j++) {
      const phase = (j * Math.PI) / 3
      b.disc(
        x + d * 0.415 * Math.cos(phase),
        h + d * 0.415 * Math.sin(phase),
        -0.236,
        0.011,
        0x27282d,
        0,
        0.56,
        0.008,
      )
    }
    // Thin facets across the reflector.
    for (let j = -2; j <= 2; j++)
      b.box(
        x + 0.041 * j,
        h,
        -0.257,
        0.004,
        d * 0.534 - 0.012 * Math.abs(j),
        0.007,
        active ? lamp : 0x5a5653,
        0.26,
        active ? 0.948 : 0,
      )
  }
  if (active && !marker) b.add('plane', x, h, -0.318, 1.013, 1.013, 1, 0xffdfa1, 0, 1, 'halo', 0, Math.PI)
}

function lowerPanel(b, side, w, model) {
  const x = (v) => side * v
  const irt = w < 1.4
  if (modern(model)) {
    if (irt) {
      const cx = x(w - 0.422)
      const color = model === 'R142' ? 0x8f1730 : 0xbc213e
      b.round(cx, 1.665, -0.129, 0.497, 0.697, 0.073, 0x343239, 0.53)
      b.round(cx, 1.668, -0.157, 0.464, 0.677, 0.044, color, 0.24)
      b.box(cx, 1.948, -0.157, 0.456, 0.126, 0.021, color, 0.31, 0, '', 0, 0, 0.083 * side)
      optic(b, cx, 1.518, 0.26, false)
      optic(b, cx, 1.817, 0.237, true)
      b.round(x(0.492), 1.529, -0.16, 0.05, 0.552, 0.043, 0x686868, 0.72)
      for (let j = 0; j < 3; j++) b.disc(x(0.494), 1.337 + j * 0.186, -0.191, 0.029, 0x45464b, 0, 0.65)
    } else {
      optic(b, x(0.731), 1.608, 0.311, false)
      optic(b, x(1.157), 1.72, 0.266, true)
      b.round(x(1.109), 1.169, -0.105, 0.55, 0.101, 0.072, 0x4c4b4c, 0.43)
      b.box(x(1.109), 1.146, -0.143, 0.46, 0.018, 0.017, 0x7c7d7d, 0.58)
      if (side > 0) {
        b.round(x(0.977), 1.929, -0.169, 0.41, 0.059, 0.062, 0x6c7279, 0.63)
        b.round(x(0.969), 1.931, -0.2, 0.341, 0.034, 0.027, 0x1a2024, 0.37)
      }
    }
  } else if (model === 'R46') {
    optic(b, x(0.743), 1.737, 0.29, false)
    optic(b, x(1.187), 1.752, 0.276, true)
    b.box(x(0.938), 1.308, -0.123, 1.035, 0.037, 0.041, 0x6b6d6f, 0.56)
    b.box(x(1.14), 1.217, -0.131, 0.41, 0.063, 0.027, dark, 0.275)
  } else {
    const pos = irt ? 0.69 : 0.806
    optic(b, x(pos), 1.439, 0.284, false)
    optic(b, x(pos), 1.867, 0.263, true)
    // Folded end guard separates the platform gap and the storm door.
    const outer = w - 0.071,
      inner = pos + 0.176
    if (irt) {
      b.round(x((outer + inner) * 0.5), 1.559, -0.107, outer - inner, 0.843, 0.065, 0x58585c, 0.327)
      b.box(x((outer + inner) * 0.5), 1.548, -0.151, outer - inner - 0.04, 0.741, 0.033, 0x292928, 0.387)
    }
    for (const dx of [inner, outer]) {
      b.pole(x(dx), 1.743, -0.179, 0.036, 1.024, 0x797c79, 0.916)
      for (const h of [1.254, 2.149]) b.box(x(dx), h, -0.158, 0.065, 0.124, 0.142, 0x474949, 0.79)
    }
    for (let j = 0; j < 4; j++) {
      b.pole(
        x((outer + inner) * 0.5),
        1.267 + j * 0.224,
        -0.207,
        0.029,
        outer - inner,
        0x656666,
        0.73,
        0,
        Math.PI / 2,
      )
      b.pole(x(inner + 0.014), 1.254 + j * 0.224, -0.208, 0.056, 0.07, 0x343539, 0.5)
    }
    b.pole(
      x((outer + inner) * 0.5),
      1.71,
      -0.22,
      0.027,
      Math.hypot(0.801, outer - inner),
      0x696967,
      0.68,
      0,
      side * 0.43,
    )
    for (const ox of [0.494, 0.514]) b.box(x(ox), 1.549, -0.128, 0.011, 0.803, 0.041, 0x4a4b49, 0.42)
  }
}

function screen(b, side, w, model) {
  const current = modern(model),
    wide = w > 1.4
  const x = (w + 0.329) * side * 0.5,
    width = w - 0.626
  const blank = side < 0 || b.visitor || b.reverse
  b.add('sash', x, 2.572, -0.146, width, 1.045, 0.051, current ? dark : 0x272522, 0.38)
  b.add('seal', x, 2.572, -0.168, width, 1.045, 0.017, current ? 0x35373a : 0x45484a, 0.43)
  const covered = side < 0 && current && wide
  if (blank) b.round(x, 2.562, 0.007, width + 0.029, 1.16, 0.069, 0x16191d, 0.251)
  if (covered) {
    // Full-height black blind panel on R143, R160 and R179 cars.
    b.round(x, 2.598, -0.16, width + 0.081, 1.248, 0.055, 0x15181c, 0.17)
    const l = model === 'R143'
    if (!l) b.box(x, 2.951, -0.196, 0.532, 0.279, 0.019, 0xffffff, 0.08, 0.21, 'flag')
    b.box(x, l ? 2.68 : 2.438, -0.203, 0.426, 0.426, 0.025, 0xffffff, 0.03, 0.296, 'medallion')
    if (l) b.box(x, 2.29, -0.202, 0.5, 0.159, 0.04, 0x68a747, 0.23)
    return
  }
  if (side < 0 && !current) {
    const r = wide ? 0.674 : 0.548
    b.box(x, 2.527, -0.063, r + 0.072, r + 0.292, 0.023, 0x19191b, 0.16)
    b.box(x, 2.54, -0.093, r, r, 0.01, 0xffffff, 0, 0.764, 'disc')
    if (model === 'R62A')
      for (const d of [-1, 1]) b.box(x, 2.541 + 0.345 * d, -0.105, 0.47, 0.019, 0.02, 0x383836, 0.32)
  }
  b.add('plane', x, 2.57, -0.118, width + 0.039, 1.097, 1, 0xffffff, 0.028, 0, 'glass')
  if (side < 0) return
  const cx = (w + 0.36) * 0.5
  b.disc(cx, 2.115, -0.175, 0.058, 0x242628, 0, 0.48, 0.092)
  if (!b.visitor && !b.reverse) b.slide = 3
  b.box(cx + 0.15, 2.587, -0.215, 0.027, 0.964, 0.024, dark, 0.28, 0, '', 0, 0, -0.206)
  b.box(cx + 0.153, 2.585, -0.236, 0.012, 0.836, 0.015, 0x5a5a57, 0.67, 0, '', 0, 0, -0.206)
  b.box(cx + 0.084, 2.358, -0.243, 0.023, 0.567, 0.022, 0x393d41, 0.49, 0, '', 0, 0, -0.352)
  b.disc(cx + 0.176, 2.591, -0.257, 0.046, 0x25262a, 0, 0.48)
  b.slide = 0
}

function stormDoor(b, model) {
  const newTech = modern(model)
  const height = newTech ? 1.981 : 2.103
  const yc = 1.102 + height * 0.5
  b.round(0, yc, -0.143, 0.878, height + 0.072, 0.089, bright, 0.53, 0, 'skin3')
  b.round(0, yc, -0.187, 0.782, height + 0.011, 0.061, dark, 0.31)
  b.round(0, yc, -0.205, 0.736, height - 0.039, 0.058, 0xbbbcb9, 0.39, 0, 'mat3')
  b.round(0, 2.584, -0.242, 0.584, 0.851, 0.053, 0x272a2a, 0.33)
  b.round(0, 2.584, -0.26, 0.523, 0.783, 0.039, 0x12181c, 0.19)
  b.add('plane', 0, 2.586, -0.288, 0.507, 0.752, 1, 0xffffff, 0.092, 0, 'glass')
  b.box(-0.272, 2.063, -0.237, 0.044, 0.122, 0.021, 0x363637, 0.45)
  b.box(-0.206, 2.064, -0.264, 0.156, 0.036, 0.052, 0x838380, 0.95)
  b.box(0, 1.218, -0.232, 0.624, 0.121, 0.02, 0x858581, 0.43, 0, 'skin3')
  b.box(0, 1.077, -0.169, 0.845, 0.044, 0.284, 0x686968, 0.52)
  for (let i = 0; i < 12; i++) b.box((i - 5.5) * 0.063, 1.103, -0.199, 0.014, 0.009, 0.23, 0x99938e, 0.44)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.disc(0.336 * side, 1.334 + i * 0.2, -0.236, 0.014, 0x676661, 0, 0.73, 0.009)
    for (const h of [1.314, 1.974, 2.832]) b.box(0.391 * side, h, -0.209, 0.053, 0.137, 0.082, 0x878884, 0.76)
    b.pole(0.417 * side, 1.759, -0.251, 0.023, 1.196, 0x83878a, 1.02)
  }
  const nr = model === 'R46' ? 2 : 3
  for (let k = 0; k < nr; k++) {
    const top = 1.765 + k * 0.339
    for (let side of [-1, 1]) {
      b.box(side * 0.404, top, -0.266, 0.063, 0.061, 0.096, dark, 0.51)
      for (let i = 0; i < 11; i++) {
        const t = (i + 0.5) / 11
        const a = t < 0.72 ? 0.66 : 0.76
        b.pole(
          t * 0.412 * side,
          top - (1 - t) * 0.31 - 0.023 * Math.sin(t * Math.PI),
          -0.307,
          i % 2 === 0 ? 0.016 : 0.025,
          0.061,
          i % 2 === 0 ? 0x434445 : 0x5f6061,
          0.82,
          0,
          -side * (Math.PI / 2 - a),
        )
      }
    }
    b.disc(0, top - 0.307, -0.309, 0.038, 0x5c5b58, 0, 0.69, 0.034)
  }
  if (newTech) {
    const w = model === 'R142' || model === 'R142A' || model === 'R188' ? 0.351 : 0.373
    b.round(0, 3.337, -0.144, 0.562, 0.391, 0.062, 0x212629, 0.24)
    b.box(0, 3.33, -0.183, w, w, 0.034, 0xffffff, 0.027, 1.047, 'disc')
  }
}

export function trainFace(b, w) {
  const { model } = b.equipment
  if (model.startsWith('R211')) return r211Face(b, w)
  const black = modern(model)
  const slim = w < 1.4
  b.group = 4
  b.add(slim ? 'faceA' : 'faceB', 0, mid, 0.013, 2 * w, height, 0.196, steel, 0.404)
  if (black) b.add(slim ? 'upperA' : 'upperB', 0, mid, -0.108, 2 * w, height, 0.029, 0x17191c, 0.16)
  for (const s of [-1, 1]) {
    b.round(s * (w - 0.08), 2.149, 0.066, 0.105, 2.134, 0.218, 0xb6b6b3, 0.557, 0, 'skin3', 0, -0.27 * s)
    for (let i = 0; i < 5; i++) b.disc(s * (w - 0.065), 1.339 + i * 0.384, -0.109, 0.018, 0x535457, 0, 0.61)
    lowerPanel(b, s, w, model)
    screen(b, s, w, model)
    b.box(s * ((w + 0.421) * 0.5), 2.02, -0.129, w - 0.611, 0.029, 0.066, black ? 0x343434 : 0x727474, 0.64)
    b.box(s * (w - 0.163), 1.104, -0.106, 0.097, 0.046, 0.054, 0x48484a, 0.53)
  }
  stormDoor(b, model)
  b.box(0, 1.037, -0.066, 1.951 * w, 0.104, 0.203, 0x414447, 0.51)
  for (let i = 0; i < 3; i++) b.box(0, 0.992 + 0.033 * i, -0.174, 1.93 * w, 0.012, 0.024, 0x848888, 0.79)
  b.box(0, 0.736, -0.149, 0.375, 0.308, 0.617, 0x444546, 0.55)
  b.box(0, 0.709, -0.491, 0.496, 0.274, 0.154, 0x787874, 0.63)
  b.round(0, 0.719, -0.576, 0.343, 0.168, 0.067, 0x2c2c2e, 0.43)
  b.box(0, 0.387, 0, w * 1.676, 0.193, 0.113, 0x353437, 0.42)
}
