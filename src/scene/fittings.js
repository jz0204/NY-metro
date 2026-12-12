// Car interior trim, in metres above the rail head.
const stainless = 0x777f86
const warmWhite = 0xb4b5ab

export function ceilingTrim(b, w, length, vintage, latest, number) {
  const middle = length * 0.5
  const grey = vintage ? 0xa19e8e : 0xb3b9b8
  const count = Math.ceil(length / 1.71),
    pitch = (length - 0.36) / count
  b.group = 3
  const x = w - 0.486
  for (let side of [-1, 1]) {
    b.box(0.285 * side, 3.145, middle, 0.014, 0.021, length - 0.22, 0x7a7973, 0.39)
    b.box(0.271 * side, 3.149, middle, 0.006, 0.023, length - 0.22, 0x353632, 0.28)
    b.box((x - 0.124) * side, 3.168, middle, 0.022, 0.052, length - 0.2, 0x7c7c70, 0.51)
    b.box((x + 0.12) * side, 3.176, middle, 0.021, 0.049, length - 0.204, 0xc9c9c0, 0.28)
    b.box(
      (w - 0.363) * side,
      3.219,
      middle,
      0.115,
      0.039,
      length - 0.192,
      0xcccdc4,
      0.34,
      0,
      '',
      0,
      0,
      -side * 0.419,
    )
    for (let j = 1; j < 8; j++) {
      const z = (j * (length - 0.17)) / 8
      b.box(side * x, 3.163, z, 0.241, 0.026, 0.036, 0x716d63, 0.43)
      b.box(side * x, 3.149, z, 0.226, 0.013, 0.022, 0xbbb8ab, 0.37)
    }
    for (let j = 0; j <= count; j++) {
      const z = 0.18 + j * pitch
      b.box(side * (0.3 + x - 0.117) * 0.5, 3.244, z, x - 0.406, 0.054, 0.018, 0x484844, 0.45)
      if (j === 0) continue
      const middle = z - pitch * 0.5
      for (const d of [-0.108, 0.108]) b.pole(side * 0.241, 3.132, middle + d, 0.015, 0.016, stainless, 0.86)
      b.box(side * 0.244, 3.144, middle, 0.031, 0.014, 0.274, 0x868881, 0.45)
    }
    // A train ID plate and polished collar above each end door.
    b.box(
      side * 0.958,
      2.983,
      number === 0 ? 1.538 : 0.352,
      0.452,
      0.121,
      0.017,
      0xffffff,
      0.03,
      0.24,
      'number' + number,
    )
    b.box(side * 0.958, 2.983, length - 0.311, 0.452, 0.121, 0.017, 0xffffff, 0.03, 0.24, 'number' + number)
  }
  for (let j = 0; j < count; j++) {
    const z = 0.18 + (j + 0.5) * pitch
    b.box(0, 3.152, z, 0.534, 0.02, pitch - 0.008, (j + number) % 3 === 0 ? grey : warmWhite, 0.142)
    b.box(0, 3.139, z - pitch * 0.5, 0.536, 0.009, 0.006, 0x555957, 0.39)
    if (j % 4 === 1) {
      b.box(0, 3.133, z, 0.241, 0.018, 0.387, 0x686965, 0.21)
      b.box(0, 3.128, z, 0.231, 0.018, 0.372, 0xb7b8ae, 0.23)
      b.box(0, 3.116, z, 0.187, 0.008, 0.318, 0xffffff, 0.16, 0.019, 'grille')
    }
  }
  if (!vintage) {
    for (const z of [1.92, length - 1.164]) {
      b.pole(0.178, 3.131, z, 0.146, 0.024, grey, 0.38)
      b.pole(0.178, 3.11, z, 0.137, 0.031, 0x757672, 0.67)
      b.add('dot', 0.178, 3.099, z, 0.118, 0.115, 0.118, 0x131820, 0.62)
    }
  }
  if (latest) {
    // Stainless three-prong stanchions on the latest fleet.
    for (let side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const z = 2.32 + ((length - 4.64) * i) / 3
        b.pole(0.117 * side, 2.172, z, 0.034, 1.096, stainless, 1.08)
        for (let d of [-1, 1])
          b.pole(0.058 * side, 2.172 + d * 0.621, z, 0.034, 0.19, stainless, 1.08, 0, side * d * 0.693)
      }
  }
}

export function trimBay(b, w, side, z, len, old, latest) {
  b.group = 3
  const x = side * (w - 0.151)
  const cover = old ? 0xafaa92 : 0xaaaead
  b.box(x, 2.782, z, 0.043, 0.076, len - 0.003, 0x787b76, 0.31)
  b.box(side * (w - 0.189), 2.781, z, 0.042, 0.037, len - 0.005, stainless, 0.63)
  b.box(side * (w - 0.177), 3.167, z, 0.026, 0.034, len - 0.01, 0x696c67, 0.61)
  for (let edge of [-1, 1]) {
    const corner = z + edge * (len * 0.5 - 0.029)
    b.box(x, 2.973, corner, 0.031, 0.388, 0.044, cover, 0.38)
    b.box(x, 2.39, corner, 0.022, 0.746, 0.06, 0x888981, 0.58)
    b.box(x, 2.067, corner, 0.023, 0.042, 0.129, stainless, 0.74)
    for (let y of [2.128, 2.672, 2.909])
      b.pole(side * (w - 0.168), y, corner, 0.014, 0.013, stainless, 0.86, 0, Math.PI * 0.5)
    if (len > 2.9) {
      const catchZ = corner - edge * 0.349
      b.box(side * (w - 0.138), 2.704, catchZ, 0.051, 0.046, 0.108, 0x1c2023, 0.19)
      b.box(side * (w - 0.153), 2.706, catchZ, 0.04, 0.03, 0.087, stainless, 0.67)
    }
  }
  if (len > 3.3) {
    b.box(side * (w - 0.19), 2.906, z, 0.009, 0.103, 0.154, 0xffffff, 0, 0.183, 'seatInfo')
    b.box(side * (w - 0.199), 2.358, z, 0.026, 0.085, 0.099, 0x8c8e86, 0.7)
    b.pole(side * (w - 0.22), 2.352, z, 0.054, 0.017, 0xb42719, 0.24, 0, Math.PI / 2)
    b.pole(side * (w - 0.212), 2.352, z, 0.068, 0.013, stainless, 0.87, 0, Math.PI / 2)
  }
}

export function architrave(b, w, side, z, old) {
  b.group = 3
  b.box(side * (w - 0.134), 3.002, z, 0.094, 0.035, 1.448, 0x373835, 0.33)
  b.box(side * (w - 0.16), 2.98, z, 0.073, 0.019, 1.417, 0x81817f, 0.47)
  for (const edge of [-1, 1]) {
    b.box(side * (w - 0.114), 2.085, z + edge * 0.661, 0.062, 1.804, 0.056, 0x6a6b62, 0.63)
    b.box(side * (w - 0.152), 2.086, z + edge * 0.653, 0.023, 1.81, 0.019, 0x262c30, 0.41)
    b.box(side * (w - 0.148), 1.596, z + edge * 0.663, 0.021, 0.815, 0.036, stainless, 0.58)
    b.box(side * (w - 0.128), 1.196, z + edge * 0.669, 0.107, 0.026, 0.066, 0x272929, 0.32)
    if (!old) {
      b.box(side * (w - 0.173), 3.106, z + edge * 0.742, 0.043, 0.189, 0.077, 0x2a2c2f, 0.37)
      b.box(side * (w - 0.196), 3.117, z + edge * 0.741, 0.008, 0.095, 0.034, 0xf99323, 0.08, -2)
    }
  }
}
