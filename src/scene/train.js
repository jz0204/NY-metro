import { Batch } from './renderer'
import { bayLayout } from '../seating.js'
import { ceilingTrim, trimBay, architrave } from './fittings'
import { trainSigns, wayfinding, cockpitLabels } from './signs'
import { vintage } from '../network'
import { workCard, classicPanel } from './classic'
import { switchPoint, switches, panelZ } from '../cab.js'

const chrome = 0x83878a,
  black = 0x14171c,
  rubber = 0x2e3033,
  metal = 0xd6dce0
const pi = Math.PI
function truck(b, w, z) {
  b.box(0, 0.58, z, w * 1.41, 0.55, 2.85, 0x242429, 0.41)
  for (const side of [-1, 1]) {
    for (const offset of [-0.91, 0.91]) {
      b.pole(0.72 * side, 0.414, z + offset, 0.813, 0.19, 0x383940, 0.8, 0, pi / 2)
      b.pole(0.9 * side, 0.414, z + offset, 0.33, 0.28, 0x595962, 0.56, 0, pi / 2)
    }
    b.box(0.99 * side, 0.45, z, 0.16, 0.16, 2.47, 0x393b3d, 0.31)
  }
}

function frontHardware(b, w, side, old, newest) {
  const x = (w + 0.36) * side * 0.5
  const rear = b.reverse,
    lens = rear ? 0xff2014 : 0xfff2c7
  // Separate bezels, marker lamps and the rolled seam at the skirt.
  if (newest) {
    b.round(x, 1.623, -0.112, w - 0.398, 0.688, 0.14, 0x173b66, 0.38)
    b.round(x, 1.635, -0.172, w - 0.473, 0.606, 0.051, 0x0f1419, 0.43)
    b.box(x + side * 0.074, 1.628, -0.207, 0.086, 0.431, 0.043, 0xe7d6a2, 0.87, 0, '', 0, 0, side * 0.46)
    b.box(x + side * 0.074, 1.628, -0.238, 0.046, 0.404, 0.019, lens, 0, 1.34, '', 0, 0, side * 0.46)
    for (let j = 0; j < 4; j++)
      b.round(x + side * (-0.046 + j * 0.089), 1.416, -0.221, 0.074, 0.068, 0.037, lens, 0.04, 1.39)
    b.disc(x - side * 0.247, 1.468, -0.21, 0.104, 0x99241a, 0.69, 0.5)
    b.box(x, 1.271, -0.149, w - 0.476, 0.032, 0.032, 0xfcbd4b, 0.46)
    for (let j = 0; j < 4; j++)
      b.box(x - side * 0.344, 1.592 + j * 0.083, -0.218, 0.034, 0.048, 0.027, 0x3b454a, 0.38)
  } else {
    if (old) {
      b.round(x, 1.557, -0.114, 0.573, 0.367, 0.093, 0x262625, 0.47)
      b.round(x, 1.558, -0.17, 0.536, 0.327, 0.029, 0x111012, 0.33)
    }
    const f = x + side * (old ? 0.084 : 0),
      z = old ? -0.071 : 0
    b.disc(f, 1.567, z - 0.1, 0.342, 0x25282b, 0, 0.52, 0.077)
    b.disc(f, 1.567, z - 0.147, 0.299, 0xaca9a2, 0, 0.93, 0.03)
    b.disc(f, 1.567, z - 0.165, 0.262, 0x242326, 0, 0.39, 0.013)
    b.disc(f, 1.567, z - 0.18, 0.221, lens, rear ? 1.16 : 1.58)
    for (let j = 0; j < 8; j++) {
      const a = j * 0.25 * pi
      b.disc(f + 0.14 * Math.cos(a), 1.567 + 0.14 * Math.sin(a), z - 0.166, 0.013, 0x27282d, 0, 0.59, 0.007)
    }
    const lamp = x - side * (old ? 0.163 : 0.273)
    b.disc(lamp, 1.588, z - 0.134, 0.159, 0x2a2725, 0, 0.61, 0.065)
    b.disc(lamp, 1.588, z - 0.172, 0.133, 0x601515, 0.29, 0.39)
    b.disc(lamp, 1.588, z - 0.185, 0.092, 0xa4221d, 0.26, 0.37)
    b.disc(x, 1.221, -0.103, 0.047, 0x232328, 0, 0.42)
  }
  if (!rear) b.add('plane', x, 1.567, -0.294, 1.49, 1.49, 1, 0xffd89d, 0, 1, 'halo', 0, pi)
  if (!old) b.disc(x + side * 0.279, 3.184, -0.112, 0.076, 0x961014, 0.72)
  // Windshield gasket and riveted cover plates.
  b.add('sash', x, 2.558, -0.096, w - 0.576, 1.04, 0.032, old ? 0x303031 : 0x121517, 0.27)
  b.box(x, 2.045, -0.113, w - 0.51, 0.022, 0.031, 0x7e7c7b, 0.59)
  b.disc(x, 2.127, -0.146, 0.047, 0x17191a, 0, 0.38)
  for (let k = 0; k < 5; k++) {
    const ox = x + side * (k - 2) * 0.153
    b.disc(ox, 1.126, -0.109, 0.015, 0x767978, 0, 0.78, 0.017)
    b.disc(ox, 1.971, -0.102, 0.015, 0x929497, 0, 0.74, 0.014)
  }
  const edge = w - 0.107
  b.round(
    side * edge,
    2.37,
    0.031,
    0.18,
    2.001,
    0.246,
    newest ? 0x1e4f85 : old ? metal : 0x23272d,
    0.42,
    0,
    old ? 'skin3' : '',
    0,
    -0.29 * side,
  )
  b.box(side * (edge + 0.074), 2.254, 0.162, 0.023, 2.21, 0.019, 0x353433, 0.53)
  for (let j = 0; j < 6; j++) b.disc(edge * side, 1.333 + j * 0.366, -0.084, 0.017, 0xc4c3b9, 0, 0.67)
  // Coupler, truck hoses, guards and the rubber tread below the storm door.
  b.box(side * 0.232, 0.888, -0.257, 0.097, 0.177, 0.41, 0x36343a, 0.4)
  b.box(side * 0.284, 0.664, -0.355, 0.078, 0.117, 0.192, 0x504a3f, 0.41)
  b.pole(side * 0.37, 0.723, -0.061, 0.079, 0.361, 0x2a292e, 0.36, 0, -0.26 * side)
  for (let i = 0; i <= 7; i++) {
    const a = (i / 7 - 0.5) * pi
    b.pole(
      side * (0.605 + 0.199 * Math.sin(a)),
      0.83 - 0.32 * Math.cos(a),
      -0.101,
      0.046,
      0.128,
      0x201e1e,
      0.27,
      0,
      -side * (pi * 0.5 - a),
    )
  }
  b.box(side * 0.743, 0.407, -0.072, 0.083, 0.41, 0.098, 0x423b38, 0.44, 0.0, 'skin3', -0.361)
  b.box(side * 0.741, 0.34, -0.108, 0.231, 0.094, 0.137, 0x262629, 0.29)
}
function nose(b, w, old, newest) {
  const body = newest ? 0x205495 : old ? metal : 0x282d34
  b.group = 4
  b.round(0, 1.51, 0.025, w * 1.96, 0.9, 0.21, metal, 0.34, 0, 'mat3')
  b.round(0, 3.245, 0.06, w * 1.92, 0.431, 0.25, body, 0.3, 0, old ? 'mat3' : '')
  b.box(0, 1.11, 0.01, w * 1.86, 0.13, 0.2, 0x42464f, 0.73)
  b.box(0, 0.76, -0.15, 0.33, 0.31, 0.61, 0x39373b, 0.55)
  b.box(0, 0.73, -0.49, 0.49, 0.25, 0.15, 0x27292e, 0.47)
  b.box(0, 0.37, 0, w * 1.69, 0.21, 0.11, 0x343537, 0.46)
  for (const side of [-1, 1]) {
    const x = (side * (w + 0.36)) / 2,
      glass = w - 0.53
    b.box(x, 2.006, 0.018, w - 0.39, 0.29, 0.2, body, 0.26)
    b.box(side * (w - 0.121), 2.56, 0.057, 0.15, 1.5, 0.22, body, 0.32)
    b.box(side * 0.402, 2.59, 0, 0.095, 1.35, 0.21, body, 0.69)
    b.box(x, 3.06, -0.009, glass, 0.105, 0.14, black, 0.31)
    b.box(x, 2.048, -0.038, glass, 0.095, 0.14, black, 0.31)
    b.box(side * (w - 0.193), 2.55, 0.002, 0.043, 1.025, 0.17, black, 0.33)
    b.box(side * 0.461, 2.55, 0.005, 0.033, 1.025, 0.17, black, 0.31)
    if (side < 0) b.round(x, 2.542, -0.011, glass, 1.009, 0.057, 0x111821, 0.46)
    b.add('plane', x, 2.53, -0.085, glass, 1, 1, 0xffffff, 0.015, 0, 'glass')
    if (newest) b.box(x, 1.86, -0.086, w - 0.37, 0.057, 0.042, 0xffce30, 0.26)
    // Wiper blade, circular headlamp, rubber gasket, marker lamp and salvage plate.
    if (!b.visitor && !b.reverse && side > 0) b.slide = 3
    b.box(x + side * 0.191, 2.489, -0.144, 0.019, 0.713, 0.017, black, 0.29, 0, '', 0, 0, -side * 0.215)
    b.box(x + side * 0.093, 2.303, -0.156, 0.016, 0.431, 0.018, 0x303538, 0.49, 0, '', 0, 0, -side * 0.451)
    b.disc(x + side * 0.187, 2.495, -0.162, 0.036, 0x242628, 0, 0.37)
    b.slide = 0
    frontHardware(b, w, side, old, newest)
  }
  b.round(0, 2.258, -0.092, 0.807, 2.318, 0.137, metal, 0.4, 0, 'mat3')
  b.round(0, 2.264, -0.176, 0.704, 2.18, 0.087, black, 0.35)
  b.round(0, 2.264, -0.217, 0.67, 2.133, 0.068, metal, 0.44, 0, 'mat3')
  b.round(0, 2.58, -0.268, 0.501, 0.792, 0.023, rubber, 0.58)
  b.round(0, 2.575, -0.289, 0.435, 0.711, 0.014, 0x192229, 0.44)
  b.add('plane', 0, 2.575, -0.299, 0.43, 0.694, 1, 0xffffff, 0.24, 0, 'glass')
  b.box(0, 3.122, -0.247, 0.491, 0.016, 0.047, 0x535456, 0.78)
  b.box(-0.231, 2.063, -0.254, 0.044, 0.122, 0.021, 0x363637, 0.45)
  b.box(-0.164, 2.064, -0.274, 0.156, 0.036, 0.052, 0x838380, 0.95)
  b.box(0, 1.218, -0.251, 0.544, 0.121, 0.02, 0x858581, 0.43, 0, 'skin3')
  b.box(0, 1.071, -0.169, 0.827, 0.047, 0.294, 0x6c6762, 0.42)
  for (let i = 0; i < 12; i++) b.box((i - 5.5) * 0.061, 1.094, -0.199, 0.014, 0.009, 0.23, 0x99938e, 0.44)
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      b.disc(0.309 * dir, 1.312 + i * 0.225, -0.256, 0.014, 0x676661, 0, 0.73, 0.009)
    for (const y of [1.334, 2.082]) b.box(0.397 * dir, y, -0.193, 0.049, 0.063, 0.109, 0x676361, 0.8)
  }
  for (const side of [-1, 1]) b.pole(0.406 * side, 1.693, -0.23, 0.032, 1.044, chrome, 1.3)
  for (let k = 0; k < 2; k++)
    for (let i = 0; i <= 22; i++) {
      const t = (i - 11) / 11
      b.add('dot', t * 0.416, 1.46 + k * 0.45 + 0.205 * t * t, -0.311, 0.043, 0.035, 0.032, 0x5d6064, 0.82)
    }
  if (old) {
    b.disc(0, 3.208, -0.255, 0.446, black)
    b.box(0, 3.207, -0.274, 0.36, 0.36, 0.015, 0xffffff, 0, 0.94, 'disc')
  } else {
    if (newest) {
      b.round(0, 3.164, -0.261, 0.418, 0.432, 0.128, 0x1a1b1f, 0.41)
      b.box(0, 3.164, -0.332, 0.39, 0.39, 0.011, 0xffffff, 0, 1.03, 'disc')
    } else {
      b.round(0.823, 3.241, -0.105, 0.488, 0.446, 0.047, 0x15191d, 0.4)
      b.box(0.823, 3.244, -0.134, 0.402, 0.399, 0.013, 0xffffff, 0, 1.03, 'disc')
    }
    b.box(-0.813, 3.266, -0.12, 0.39, 0.23, 0.014, 0xffffff, 0, 0.31, 'flag')
    if (!newest) b.box(0.654, 1.835, -0.137, 0.17, 0.17, 0.012, 0xffffff, 0, 0.21, 'logo')
  }
}
function consolePanel(b, old) {
  cockpitLabels(b.view)
  b.group = 3
  b.box(0.774, 1.651, 0.213, 0.85, 1.11, 0.483, 0x525558, 0.14, 0, 'skin3')
  b.box(0.773, 2.203, 0.261, 0.868, 0.019, 0.441, old ? 0x585b4a : 0x353a3b, 0.187, 0, 'skin3')
  b.box(0.764, 2.172, 0.498, 0.866, 0.077, 0.035, 0x202224, 0.162, 0, 'skin3')
  for (let i = 0; i < 13; i++)
    if (i !== 6 && i !== 7) b.pole(0.407 + i * 0.062, 0.5 + 1.716, 0.447, 0.009, 0.005, 0x818384, 0.7)
  for (const x of [0.517, 0.995]) {
    for (const y of [2.18, 2.33]) b.disc(x, y, 0.161, 0.011, 0xb7c0c2, 0, 0.6, 0.008)
  }
  for (let j = 0; j < 12; j++) {
    b.box(0.414 + j * 0.064, 2.208, 0.074, 0.047, 0.033, 0.005, 0x191c1c, 0.25)
  }
  if (old) workCard(b)
  else {
    // Separate navigation monitor angled inward toward the operator.
    const ax = 0.444,
      ay = 2.416,
      az = 0.307,
      ar = 1.107
    b.box(ax - 0.048, ay - 0.071, az, 0.067, 0.22, 0.16, 0x14181c, 0.23)
    b.round(ax, ay, az, 0.313, 0.217, 0.054, 0x1f2325, 0.26, 0, '', 0, ar)
    b.add(
      'plane',
      ax + 0.0258,
      ay + 0.005,
      az + 0.0136,
      0.276,
      0.177,
      1,
      0xffffff,
      0,
      0.915,
      'monitor',
      0,
      ar,
    )
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) * 0.032
      b.box(
        ax + 0.026 + u * Math.cos(ar),
        ay - 0.095,
        az + 0.0139 - u * Math.sin(ar),
        0.023,
        0.009,
        0.006,
        i === 6 ? 0x56d984 : 0x777b77,
        0.21,
        0.33,
        '',
        0,
        ar,
      )
    }
  }
  const p = b.view.sim.spec.width / 2 - 0.151
  b.round(p, 2.495, 0.272, 0.067, 0.317, 0.256, 0x1c2021, 0.18)
  b.add('plane', p - 0.034, 2.495, 0.272, 0.224, 0.286, 1, 0xffffff, 0.017, 0.48, 'radio', 0, -pi / 2)
  b.round(p - 0.067, 2.498, 0.434, 0.067, 0.222, 0.061, 0x1d2123, 0.26)
  for (let i = 0; i < 8; i++) b.box(p - 0.103, 2.54 + i * 0.006, 0.434, 0.012, 0.0021, 0.043, 0x757579, 0.16)
  for (let k = 0; k < 17; k++) {
    b.pole(p - 0.085, 2.384 - 0.008 * k, 0.436, 0.026, 0.005, 0x161719, 0.22)
  }
  b.add('plane', p - 0.026, 2.26, 0.337, 0.161, 0.046, 1, 0xffffff, 0.068, 0.22, 'cabType', 0, -pi / 2)
  b.box(0.809, 2.218, 0.28, 0.258, 0.014, 0.124, 0x292b2b, 0.34, 0, 'skin3')
  b.add('plane', 0.802, 2.227, 0.328, 0.251, 0.035, 1, 0xffffff, 0, 0.38, 'switches', -pi / 2)
  b.add('plane', 1.059, 2.216, 0.411, 0.11, 0.023, 1, 0xffffff, 0, 0.42, 'lever', -pi / 2)
  b.round(0.766, 2.13, 0.238, 0.889, 0.164, 0.52, 0x21242a, 0.63)
  if (old) classicPanel(b)
  else {
    b.round(0.755, 2.261, 0.083, 0.516, 0.203, 0.12, 0x14171b, 0.23, 0, '', -0.23)
    b.box(0.755, 2.264, 0.154, 0.436, 0.139, 0.012, 0xffffff, 0, 1, 'instrument', -0.23)
  }
  for (const x of [0.456, 1.126]) {
    b.pole(x, 2.553, 0.064, 0.036, 1.05, 0x30383c, 0.53)
    for (let i = 0; i < 7; i++) b.disc(x, 2.22 + i * 0.125, 0.083, 0.015, 0x636669, 0, 0.77, 0.007)
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.47 + 0.054 * i
    b.pole(x, 2.216, 0.244, 0.041, 0.016, 0xb3b8ba, 0.92)
    b.pole(x, 2.211, 0.244, 0.035, 0.031, black, 0.34)
    b.pole(x, 2.232, 0.244, 0.023, 0.019, [0xff4b2d, 0xe5cb52, 0x39bc62, 0x5b7281][i], 0.21)
    b.box(x, 2.215, 0.304, 0.043, 0.009, 0.017, 0xd4d3c5)
    b.add('plane', x, 2.22, 0.304, 0.043, 0.017, 1, 0xffffff, 0.04, 0.32, i < 2 ? 'close' : 'open', -pi / 2)
    b.box(x, 2.216, 0.275, 0.032, 0.013, 0.007, i === 0 ? 0xdd2120 : 0x252722, 0.04, 0.38)
  }
  for (let k = 0; k < switches.length; k++) {
    const x = switchPoint(k)
    b.box(x, 2.223, panelZ, 0.028, 0.015, 0.062, 0x0c0f12, 0.23)
    b.slide = k + 4
    b.round(x, 2.231, panelZ, 0.023, 0.019, 0.051, 0x313635, 0.34)
    b.box(x, 2.241, panelZ - 0.015, 0.013, 0.002, 0.005, 0x8ae39b, 0, -3 - k)
    for (let d = 0; d < 3; d++)
      b.box(x, 2.241, panelZ + 0.007 + 0.004 * d, 0.016, 0.002, 0.0018, 0x171a1c, 0.31)
    b.slide = 0
  }
  b.pole(0.818, 2.218, 0.393, 0.076, 0.012, 0x919395, 0.77)
  b.pole(0.818, 2.23, 0.393, 0.069, 0.022, 0x14191b, 0.44)
  b.pole(0.818, 2.248, 0.393, 0.054, 0.022, 0xf4b82a, 0.28)
  b.add('plane', 0.818, 2.215, 0.45, 0.076, 0.027, 1, 0xffffff, 0, 0.44, 'horn', -pi / 2)
  b.box(1.065, 2.231, 0.249, 0.145, 0.055, 0.158, black, 0.36)
  b.add('plane', 1.065, 2.261, 0.249, 0.14, 0.157, 1, 0xffffff, 0, 0.51, 'leverPlate', -pi / 2)
  b.round(1.065, 2.27, 0.249, 0.067, 0.026, 0.091, 0x1e2528, 0.22)
  b.slide = 2
  b.pole(1.065, 2.328, 0.249, 0.036, 0.164, chrome, 1.2)
  b.pole(1.065, 2.406, 0.249, 0.072, 0.153, black, 0.44, 0, pi / 2)
  for (const side of [-1, 1]) {
    b.pole(1.065 + side * 0.077, 2.406, 0.249, 0.063, 0.008, 0x7f8586, 0.93, 0, pi / 2)
    b.pole(1.065 + side * 0.082, 2.406, 0.249, 0.042, 0.006, 0x16181b, 0.21, 0, pi / 2)
  }
  for (let j = -3; j <= 3; j++)
    b.pole(1.065 + 0.019 * j, 2.406, 0.249, 0.073, 0.003, 0x151618, 0.24, 0, pi / 2)
  b.pole(1.065, 2.291, 0.249, 0.056, 0.039, 0x252728, 0.21)
  b.slide = 0
  b.box(0.302, 2.29, 0.67, 0.096, 2.254, 1.205, 0x535960, 0.24, 0, 'skin3')
  b.box(0.364, 2.64, 0.36, 0.026, 0.53, 0.093, 0x242a2e, 0.14)
  for (let j = 0; j < 12; j++) b.box(0.378, 2.556 + 0.017 * j, 0.355, 0.003, 0.005, 0.069, 0x171a1c, 0.27)
  b.box(0.84, 2.29, 1.32, 1.012, 2.254, 0.103, 0x849099, 0.43)
}
function transverse(b, w, side, z, facing) {
  const x = side * (w - 0.612),
    rail = side * (w - 1.051)
  // The pair nearest the door faces down the car, with a grab rail
  // across the back, a raised stainless edge and a recessed plinth.
  b.box(x, 1.42, z, 0.846, 0.29, 0.415, 0x818079, 0.41, 0, 'skin3')
  b.box(x, 1.289, z, 0.63, 0.221, 0.27, 0x4e514f, 0.48)
  b.box(x, 1.773, z - 0.215 * facing, 0.878, 0.485, 0.055, 0x71746d, 0.47, 0, 'skin3')
  b.round(x, 1.778, z - 0.25 * facing, 0.771, 0.398, 0.023, 0xa4a299, 0.32, 0, 'skin3')
  b.pole(x, 2.04, z - 0.218 * facing, 0.044, 0.863, chrome, 1.06, 0, pi / 2)
  for (const arm of [side * (w - 0.175), rail]) {
    b.pole(arm, 1.775, z - 0.216 * facing, 0.036, 0.565, chrome, 0.95)
    b.pole(arm, 1.803, z, 0.037, 0.452, chrome, 1.01, pi / 2)
    b.pole(arm, 1.665, z + 0.211 * facing, 0.032, 0.291, chrome, 1.095)
    b.pole(arm, 1.533, z, 0.035, 0.475, chrome, 0.99, pi / 2)
    b.add('dot', arm, 1.806, z + 0.211 * facing, 0.04, 0.04, 0.04, chrome, 0.92)
  }
  b.pole(rail, 2.572, z - 0.21 * facing, 0.035, 1.118, chrome, 1.02)
  b.pole(side * (w - 0.832), 3.113, z - 0.21 * facing, 0.034, 0.47, chrome, 0.98, 0, pi / 2)
  for (const [dx, tint] of [
    [0.394, 0xdb7738],
    [0.831, 0xe4ae52],
  ]) {
    b.add('bucket', side * (w - dx), 1.64, z, 1, 1, 0.431, tint, 0.32, -1, '', 0, pi * 0.5 * facing)
  }
}

function seats(b, side, w, from, span, old) {
  const bay = bayLayout(b.view.sim.spec, from, from + span)
  const { start, length, count, spacing: width } = bay
  for (const pair of bay.pairs) transverse(b, w, side, pair.z, pair.facing)
  const center = start + length * 0.5
  const x = side * (w - 0.36)
  const fresh = b.view.sim.spec.model.startsWith('R211')
  const seat = fresh ? 0x163f76 : 0x3e79ad
  // Recessed stainless heater cabinet, kick strip, vent and fastening lip.
  b.box(x, 1.369, center, 0.404, 0.299, length - 0.081, 0xa3a6a7, 0.33, 0, 'skin3')
  b.box(side * (w - 0.564), 1.237, center, 0.023, 0.121, length - 0.062, 0x444542, 0.47)
  b.box(side * (w - 0.577), 1.342, center, 0.017, 0.071, length - 0.077, 0x121719, 0.16)
  for (let j = 0; j < 3; j++)
    b.box(side * (w - 0.589), 1.316 + j * 0.025, center, 0.017, 0.011, length - 0.077, 0x6c6c67, 0.59)
  b.box(side * (w - 0.576), 1.463, center, 0.029, 0.151, length - 0.059, 0xa6a6a2, 0.45, 0, 'skin3')
  b.box(side * (w - 0.582), 1.521, center, 0.032, 0.033, length - 0.077, 0x292b2e, 0.38)
  b.pole(side * (w - 0.595), 1.539, center, 0.033, length - 0.047, chrome, 0.95, pi / 2)
  // The seam between the mouldings is underlaid by a darker backing.
  b.box(side * (w - 0.173), 1.791, center, 0.041, 0.438, length - 0.063, old ? 0x773711 : 0x143455, 0.16)
  b.box(side * (w - 0.187), 2.061, center, 0.1, 0.047, length - 0.061, 0x262a2c, 0.36)
  b.pole(side * (w - 0.238), 2.066, center, 0.03, length - 0.07, chrome, 0.9, pi / 2)
  for (let j = 0; j < count; j++) {
    const z = start + 0.033 + width * (j + 0.5)
    const shade = old ? [0xc95824, 0xe68a31, 0xe9b857, 0xe9b857, 0xe68a31, 0xc95824][j % 6] : seat
    b.add(
      old ? 'bucket' : 'bench',
      x,
      1.64,
      z,
      1,
      1,
      width - (old ? 0.006 : 0.0015),
      shade,
      0.32,
      -1,
      '',
      0,
      side < 0 ? pi : 0,
    )
    if (j % 2 === 1) {
      b.box(side * (w - 0.592), 1.446, z, 0.005, 0.112, 0.006, 0x373733, 0.3)
      for (const top of [-0.038, 0.038])
        b.pole(side * (w - 0.598), 1.449 + top, z + 0.025, 0.012, 0.017, chrome, 0.92, 0, pi / 2)
    }
  }
  for (const z of [start + 0.022, start + length - 0.022]) {
    b.pole(side * (w - 0.573), 2.18, z, 0.036, 2.007)
    b.pole(x, 1.968, z, 0.036, 0.445, chrome, 1.1, 0, pi / 2)
    b.round(x, 1.761, z, 0.443, 0.324, 0.028, old ? 0x8e8d82 : 0xa5aaac, 0.59, 0, 'skin3')
    b.round(x, 1.763, z, 0.396, 0.275, 0.031, old ? 0x9e9d91 : 0xb3b5b1, 0.34, 0, 'skin3')
    for (const y of [1.659, 1.856])
      for (const offset of [-0.161, 0.161]) {
        b.add('rod', x + offset, y, z, 0.016, 0.036, 0.016, 0x696a6c, 0.77, 0, '', pi / 2)
      }
    b.pole(side * (w - 0.573), 1.212, z, 0.069, 0.048, chrome, 0.88)
    b.pole(side * (w - 0.573), 1.185, z, 0.105, 0.014, 0x656768, 0.8)
    for (const y of [1.964, 2.226]) b.pole(side * (w - 0.573), y, z, 0.049, 0.067, chrome, 0.85)
    b.pole(side * (w - 0.573), 2.94, z, 0.061, 0.077, chrome, 0.85)
    b.pole(side * (w - 0.599), 2.951, z, 0.051, 0.068, chrome, 0.9, 0, pi / 2)
    b.pole(side * (w - 0.573), 3.083, z, 0.047, 0.114, chrome, 0.95)
    b.pole(side * (w - 0.573), 3.144, z, 0.11, 0.024, 0x666564, 0.89)
    b.pole(side * (w - 0.573), 1.589, z, 0.055, 0.12, chrome, 0.91)
    b.pole(x, 2.225, z, 0.03, 0.444, chrome, 0.98, 0, pi / 2)
    if (fresh) {
      b.pole(x, 2.657, z, 0.032, 0.444, chrome, 0.96, 0, pi / 2)
      b.add('plane', x, 2.287, z, 0.406, 0.712, 1, 0xbbe0ed, 0.39, 0, 'glass')
    }
  }
}
function sidePanels(b, w, side, start, end, old, newest, detail) {
  const len = end - start,
    z = (start + end) * 0.5,
    x = side * (w - 0.053)
  b.group = 4
  b.box(x, 1.582, z, 0.097, 0.98, len, metal, 0.36, 0, 'mat3')
  b.box(x, 3.073, z, 0.097, 0.559, len, newest ? 0x21519a : metal, 0.38, 0, newest ? '' : 'mat3')
  for (let j = 0; j < (old ? 7 : 3); j++) {
    b.box(w * side, 1.227 + j * 0.091, z, 0.032, 0.028, len, chrome, 0.56)
  }
  if (newest) b.box(w * side, 1.987, z, 0.027, 0.061, len, 0xffb71c, 0.32)
  const n = len > 2.7 ? 2 : 1
  for (let i = 0; i < n; i++) {
    const mid = start + (len * (i + 0.5)) / n,
      span = len / n,
      width = span - 0.41
    b.group = 4
    b.add('plane', x, 2.426, mid, width, 0.692, 1, 0xffffff, 0.145, 0, 'glass', 0, pi / 2)
    const close = detail || (start < 0.5 && !b.visitor && (!b.view.low || b.z === 0))
    if (close) {
      b.add('sash', x, 2.432, mid, width, 0.737, 0.096, metal, 0.39, 0, 'mat3', 0, pi / 2)
      b.add('seal', x, 2.432, mid, width, 0.737, 0.113, 0x16181a, 0.23, 0, '', 0, pi / 2)
    }
    for (const dir of [-1, 1]) {
      b.box(x, 2.427, mid + dir * (span / 2 - 0.108), 0.097, 0.753, 0.22, metal, 0.42, 0, 'mat3')
      if (close) continue
      b.box(x, 2.431, mid + (dir * width) / 2, 0.135, 0.752, 0.078, black, 0.31)
      b.box(x, 2.427 + dir * 0.369, mid, 0.142, 0.066, width, black, 0.41)
    }
  }
  if (!detail) {
    if (start > 0.5 && len > 1.1) {
      // Silhouette and upholstery visible from across the platform. These
      // use the same bay layout as the fully explorable compartment.
      b.group = 3
      const bay = bayLayout(b.equipment, start, end)
      const center = bay.start + bay.length * 0.5
      const next = side * (w - 0.36)
      const color = newest ? 0x163f76 : 0x3e79ad
      b.box(next, 1.395, center, 0.446, 0.34, bay.length - 0.046, 0x84898a, 0.43, 0, 'skin3')
      b.box(side * (w - 0.187), 1.831, center, 0.071, 0.45, bay.length - 0.071, old ? 0xa45725 : color, 0.16)
      const n = old ? bay.count : 1
      for (let j = 0; j < n; j++) {
        const depth = (bay.length - 0.07) / n
        const shade = old ? [0xce632b, 0xe58d37, 0xe9b857, 0xe9b857, 0xe58a34, 0xce632b][j % 6] : color
        b.add(
          'bench',
          next,
          1.64,
          bay.start + 0.035 + depth * (j + 0.5),
          1,
          1,
          depth - 0.009,
          shade,
          0.29,
          0.13,
          '',
          0,
          side < 0 ? pi : 0,
        )
      }
      for (const pair of bay.pairs) {
        b.box(side * (w - 0.637), 1.431, pair.z, 0.874, 0.334, 0.432, 0x8f918c, 0.43)
        b.add(
          'bench',
          side * (w - 0.618),
          1.64,
          pair.z,
          1,
          1,
          0.864,
          0xe59941,
          0.28,
          0.13,
          '',
          0,
          pi * 0.5 * pair.facing,
        )
        b.pole(side * (w - 1.065), 2.26, pair.z - 0.21 * pair.facing, 0.037, 1.76)
      }
      for (const pole of [bay.start + 0.021, bay.start + bay.length - 0.021]) {
        b.pole(side * (w - 0.577), 2.17, pole, 0.036, 2.016)
        b.pole(next, 1.973, pole, 0.034, 0.452, chrome, 1.1, 0, pi / 2)
      }
      b.box(side * (w - 0.109), 2.971, z, 0.047, 0.36, len - 0.171, 0xd3d9d8, 0.12)
      b.box(
        side * (w - 0.14),
        2.972,
        z,
        0.019,
        0.301,
        Math.min(len - 0.221, 1.79),
        0xffffff,
        0.04,
        0.26,
        ['skyline', 'greenway', 'ad'][(Math.floor(z / 4) + Math.floor(b.z)) % 3],
      )
    }
    return
  }
  b.group = 3
  b.box((w - 0.113) * side, 1.607, z, 0.055, 0.942, len, 0xdfded6, 0.17)
  b.box((w - 0.113) * side, 2.994, z, 0.055, 0.463, len, 0xdeddd6, 0.17)
  const width = Math.min(1.376, len - 0.197),
    number = len > 3.47 ? 2 : 1
  const choice = Math.floor(z * 0.23 + Math.floor(b.z / 10)) + (side > 0 ? 0 : 2)
  for (let j = 0; j < number; j++) {
    const at = z + (j - (number - 1) / 2) * (width + 0.065)
    b.box((w - 0.145) * side, 2.982, at, 0.031, 0.336, width + 0.048, 0x969997, 0.57)
    b.box(
      (w - 0.163) * side,
      2.982,
      at,
      0.012,
      0.305,
      width,
      0xffffff,
      0.05,
      0.17,
      ['ad', 'greenway', 'art', 'skyline'][(choice + j) % 4],
    )
  }
  if (len > 3.47) {
    b.box(side * (w - 0.155), 2.458, z, 0.04, 0.546, 0.189, 0x575955, 0.57)
    b.box(side * (w - 0.179), 2.458, z, 0.024, 0.494, 0.177, 0xffffff, 0.12, 0.29, 'intercom')
  }
  trimBay(b, w, side, z, len, old, newest)
  seats(b, side, w, start, end - start, old)
}
function doors(b, w, side, z, detail, old) {
  const x = side * (w - 0.056)
  b.group = 4
  b.box(x, 3.212, z, 0.099, 0.303, 1.34, metal, 0.51, 0, 'mat3')
  b.box(x, 1.141, z, 0.132, 0.054, 1.34, chrome, 0.66)
  // Two outward-facing lenses above the leading jamb. Controlled by the
  // actual door state and platform side for this particular consist.
  b.box(side * (w + 0.006), 3.208, z - 0.704, 0.031, 0.159, 0.086, 0x303536, 0.58)
  b.add(
    'disk',
    side * (w + 0.027),
    3.239,
    z - 0.704,
    0.055,
    0.023,
    0.055,
    0xef240e,
    0.24,
    -2,
    '',
    0,
    0,
    pi / 2,
  )
  b.add('disk', side * (w + 0.027), 3.174, z - 0.704, 0.05, 0.021, 0.05, 0x584733, 0.34, 0, '', 0, 0, pi / 2)
  if (detail) {
    b.box(side * (w + 0.001), 3.057, z, 0.019, 0.02, 1.347, 0x515557, 0.71)
    for (const dir of [-1, 1]) {
      b.box(side * (w + 0.009), 2.108, z + dir * 0.682, 0.043, 1.89, 0.024, 0x777e81, 0.76)
      for (let j = 0; j < 6; j++)
        b.add(
          'disk',
          side * (w + 0.031),
          1.262 + j * 0.34,
          z + dir * 0.682,
          0.012,
          0.004,
          0.012,
          0xb1b6b7,
          0.69,
          0,
          '',
          0,
          0,
          pi / 2,
        )
    }
    b.group = 3
    for (let i = 0; i < 5; i++) b.box((w - 0.03 * i) * side, 1.177, z, 0.014, 0.011, 1.296, 0xbdbab4, 0.89)
    architrave(b, w, side, z, old)
    b.box((w - 0.139) * side, 3.118, z, 0.054, 0.238, 1.48, 0x7f8383, 0.5)
    b.box((w - 0.143) * side, 3.128, z, 0.065, 0.161, 1.4, 0xffffff, 0.08, 0.28, 'strip')
  }
  for (const dir of [-1, 1]) {
    b.group = 4
    b.box(x, 2.11, z + 0.65 * dir, 0.156, 1.894, 0.051, black, 0.51)
    b.slide = dir * 0.588
    const mid = z + 0.316 * dir
    b.add('plane', x, 2.426, mid, 0.46, 0.691, 1, 0xffffff, 0.16, 0, 'glass', 0, pi / 2)
    if (detail) {
      b.add('sash', x, 2.424, mid, 0.491, 0.715, 0.059, 0xb9c2c9, 0.46, 0, 'mat3', 0, pi / 2)
      b.add('seal', x, 2.424, mid, 0.491, 0.715, 0.077, 0x181b1d, 0.23, 0, '', 0, pi / 2)
    }
    b.box(x, 1.61, mid, 0.059, 0.946, 0.626, 0xb9c2c9, 0.46, 0, 'mat3')
    b.box(x, 2.912, mid, 0.056, 0.316, 0.626, 0xcfd5d6, 0.54, 0, 'mat3')
    b.box(x, 2.105, mid - dir * 0.302, 0.089, 1.92, 0.024, black, 0.24)
    for (const sign of [-1, 1]) {
      b.box(x, 2.424, mid + 0.272 * sign, 0.064, 0.753, 0.083, 0xa5a9ad, 0.68)
      if (detail) continue
      b.box(x, 2.428, mid + 0.233 * sign, 0.083, 0.706, 0.045, black, 0.28)
      b.box(x, 2.427 + 0.347 * sign, mid, 0.082, 0.041, 0.461, black, 0.27)
    }
    if (detail) {
      b.group = 3
      b.box(x - side * 0.039, 1.301, mid, 0.014, 0.187, 0.52, 0xbbbdbe, 0.43, 0, 'skin3')
      b.box(x + side * 0.031, 2.963, mid, 0.014, 0.069, 0.37, 0xffffff, 0.09, 0.24, 'standClear')
      b.box(
        x - side * 0.043,
        2.894,
        mid,
        0.014,
        0.133,
        0.438,
        0xffffff,
        0.09,
        0.16,
        dir > 0 ? 'safety' : 'warning',
      )
      b.box(x - side * 0.051, 1.964, mid, 0.019, 0.069, 0.51, 0xffffff, 0, 0.25, 'caution')
    }
    b.slide = 0
  }
}
export function buildTrain(view, other = null, trail = false, active = 1) {
  if (!other) {
    trainSigns(view)
    wayfinding(view, view.sim.p.stops[view.sim.i])
  }
  const b = new Batch(view)
  const { spec, p } = other || view.sim
  b.equipment = spec
  b.visitor = !!other
  const { length, cars, width, doors: count } = spec
  const old = vintage(p.line),
    newest = spec.model.startsWith('R211')
  const w = width / 2
  for (let car = trail ? 1 : 0; car < (trail || other ? cars : 1); car++) {
    const detail = !other && (!view.low || car === 0 || car === active)
    b.z = car * length
    b.reverse = false
    b.group = 4
    b.box(0, 0.957, length * 0.5, width - 0.195, 0.327, length - 0.3, 0x343742, 0.48)
    b.box(0, 0.697, length * 0.5, 1.91, 0.482, length * 0.42, 0x45484d, 0.31)
    if (car < 3 || !other || !view.low) {
      truck(b, w, 2.36)
      truck(b, w, length - 2.36)
    }
    b.box(0, 3.344, length * 0.5, width - 0.106, 0.109, length - 0.126, 0xc3c2b7, 0.28, 0, 'skin3')
    b.add('crown', 0, 3.41, length * 0.5, width, 0.184, length - 0.163, metal, 0.44, 0, 'skin3')
    for (const sign of [-1, 1]) {
      b.box((w - 0.037) * sign, 3.329, length * 0.5, 0.082, 0.055, length - 0.121, 0x9da09e, 0.55)
      b.box((w - 0.166) * sign, 3.409, length * 0.5, 0.078, 0.067, length - 0.167, 0x696a67, 0.42)
    }
    for (const pos of [length * 0.249, length * 0.751]) {
      b.round(0, 3.535, pos, 1.554, 0.191, 2.831, 0x918f8a, 0.26, 0, 'skin3')
      b.box(0, 3.643, pos, 1.203, 0.041, 2.243, 0x383a37, 0.38)
      for (let j = -4; j <= 4; j++) b.box(0.122 * j, 3.664, pos, 0.062, 0.019, 2.302, 0x858689, 0.57)
    }
    if (car === cars - 1) {
      b.z = spec.total
      b.reverse = true
      nose(b, w, old, newest)
      b.reverse = false
      b.z = car * length
    }
    if (car === 0) {
      nose(b, w, old, newest)
      if (detail) consolePanel(b, old)
    } else b.box(0, 2.262, 0.104, width - 0.116, 2.23, 0.134, metal, 0.42, 0, 'mat3')
    b.group = 3
    b.box(0, 3.234, length * 0.5, 0.592, 0.157, length - 0.169, 0xcacdc8, 0.17)
    if (detail) ceilingTrim(b, w, length, old, newest, car)
    b.box(0, 1.115, length * 0.5, width, 0.121, length - 0.126, 0x878993, 0.26, 0, 'skin2')
    b.box(0, 2.261, length - 0.21, width - 0.098, 2.249, 0.142, 0xadb4bb, 0.21, 0, 'skin3')
    if (detail) {
      const z = length - 0.29
      b.round(0, 2.14, z, 0.862, 2.016, 0.079, 0x292d31, 0.41)
      b.round(0, 2.14, z - 0.042, 0.773, 1.94, 0.048, 0xdee0e0, 0.44, 0, 'skin3')
      b.round(0, 2.457, z - 0.073, 0.574, 0.664, 0.042, 0x292d31, 0.32)
      b.round(0, 2.457, z - 0.102, 0.52, 0.605, 0.027, 0x111920, 0.47)
      b.box(0, 1.875, z - 0.091, 0.511, 0.07, 0.019, 0xffffff, 0.08, 0.28, 'caution')
      b.pole(-0.464, 2.015, z - 0.169, 0.034, 0.92)
      b.box(0.841, 2.355, z - 0.008, 0.583, 0.892, 0.033, 0xffffff, 0.03, 0.22, 'cityGuide')
    }
    for (const side of [-1, 1]) {
      b.group = 3
      b.box(
        side * (w - 0.245),
        3.281,
        length * 0.5,
        0.427,
        0.203,
        length - 0.104,
        0xc5c8c5,
        0.12,
        0,
        '',
        0,
        0,
        -side * 0.39,
      )
      b.box(side * (w - 0.487), 3.222, length * 0.5, 0.238, 0.106, length - 0.263, 0x625e55, 0.58)
      for (let i = 0; i < 8; i++) {
        b.box(
          side * (w - 0.487),
          3.165,
          ((i + 0.5) * (length - 0.17)) / 8,
          0.204,
          0.009,
          (length - 0.17) / 8 - 0.049,
          0xfffcf3,
          0,
          1.16,
        )
      }
      if (!detail) b.pole(side * (w - 0.612), 2.951, length * 0.5, 0.033, length - 1, chrome, 1.1, pi / 2)
      if (detail) {
        b.pole(side * (w - 0.612), 2.951, length * 0.5, 0.033, length - 1, chrome, 1.13, pi / 2)
        b.pole(side * 0.316, 3.249, length * 0.5, 0.04, length - 0.189, 0x5b6060, 0.37, pi / 2)
        for (let j = 0; j < 11; j++)
          b.box(side * (0.36 + j * 0.03), 3.265, length * 0.5, 0.016, 0.04, length - 0.24, 0x757879, 0.18)
      }
      const margin = 2.32
      let start = 0.105
      for (let j = 0; j < count; j++) {
        const z = margin + ((length - 2 * margin) * j) / (count - 1)
        sidePanels(b, w, side, start, z - 0.67, old, newest, detail && j !== 0)
        doors(b, w, side, z, detail, old)
        start = z + 0.67
        if (j === 1) {
          b.group = 4
          b.box(side * (w + 0.003), 3.025, z + 1.604, 0.02, 0.258, 1.735, 0x64686a, 0.6)
          b.box(side * (w + 0.008), 3.025, z + 1.604, 0.023, 0.235, 1.711, 0xffffff, 0, 0.91, 'destination')
        }
        if (side === 1) {
          b.group = 3
          b.pole(0, 2.194, z, 0.038, 2.122)
          for (const y of [1.191, 3.124]) {
            b.pole(0, y, z, 0.11, 0.026, chrome, 0.73)
            b.pole(0, y > 2 ? y - 0.035 : y + 0.035, z, 0.056, 0.067, chrome, 0.93)
          }
        }
      }
      sidePanels(b, w, side, start, length - 0.109, old, newest, detail)
      b.group = 4
      b.box(side * (w + 0.002), 3.094, 0.71, 0.02, 0.231, 0.76, 0x60666a, 0.72)
      b.box(side * (w + 0.006), 3.094, 0.71, 0.02, 0.212, 0.738, 0xffffff, 0, 0.43, 'number' + car)
      b.box(side * (w + 0.006), 1.721, 0.611, 0.022, 0.257, 0.446, 0xffffff, 0, 0.61, 'flag')
      b.box(side * (w + 0.006), 1.665, 1.272, 0.022, 0.269, 0.269, 0xffffff, 0, 0.37, 'logo')
    }
    if (detail) {
      b.group = 3
      // A full cab partition belongs in the first car, while the other
      // cars have their gangway bulkhead right at the car end.
      if (car > 0) b.z -= 1.186
      b.box(0.832, 2.414, 1.53, 0.63, 0.689, 0.046, 0x7b7f82, 0.38, 0, 'skin3')
      b.box(0.835, 2.437, 1.556, 0.601, 0.592, 0.024, 0xffffff, 0.063, 0.21, 'cityGuide')
      b.box(0, 2.166, 1.443, width - 0.16, 2.164, 0.147, 0xdadee0, 0.23, 0, 'mat3')
      b.round(-0.045, 2.153, 1.526, 0.787, 2.01, 0.063, 0x60676a, 0.51)
      b.round(-0.045, 2.146, 1.563, 0.731, 1.93, 0.032, 0xd5d8d9, 0.43, 0, 'mat3')
      b.round(-0.045, 2.461, 1.597, 0.53, 0.63, 0.037, 0x252930, 0.47)
      b.box(0, 3.031, 1.624, 1.455, 0.178, 0.035, 0xffffff, 0, 0.99, 'destination')
      b.box(-0.81, 2.329, 1.532, 0.628, 0.938, 0.034, 0xffffff, 0, 0.11, 'poster')
      b.pole(0.614, 2.14, 1.651, 0.037, 1.977)
      b.box(0.342, 2.041, 1.601, 0.084, 0.24, 0.042, 0x363943, 0.49)
      b.pole(0.334, 2.071, 1.633, 0.049, 0.062, chrome, 0.78, pi / 2)
      b.pole(0.276, 2.07, 1.666, 0.027, 0.166, chrome, 0.94, 0, pi / 2)
      b.box(-0.043, 2.404, 1.618, 0.427, 0.493, 0.019, 0x11181d, 0.29)
      b.box(-0.043, 1.98, 1.603, 0.528, 0.094, 0.038, 0xffffff, 0.14, 0.24, 'caution')
      if (car > 0) b.z += 1.186
    }
  }
  if (other) {
    for (const item of b.items.values()) {
      if (/^(disc|destination|number[0-9]+)$/.test(item.image))
        item.image = 'visitor' + other.slot + item.image
      for (let i = 2; i < item.props.length; i += 4) item.props[i] = 4 + other.slot
    }
  }
  b.draw()
  return b
}
