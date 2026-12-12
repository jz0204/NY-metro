import { halfJoin } from './articulation.js'

// The portal frames are fixed to the individual bodies. The pleated
// rubber, ceiling, handrails and overlapping deck plates ride in the
// interpolated joint frame. All local distances are metres from the seam.
export function gangway(b, w, length, car, detail) {
  const anchor = b.z
  b.z += length
  b.group = 3
  const aperture = 0.773
  const soft = b.visitor || (b.view.numbers?.[car] ?? 4050) >= 4050
  const panel = 0xdadbd6,
    metal = 0x848a90,
    rubber = 0x25282c,
    blue = 0x18447e
  for (const side of [-1, 1]) {
    const wall = side * (w + aperture - 0.099) * 0.5
    for (const direction of [-1, 1]) {
      const z = direction * halfJoin
      b.box(wall, 2.168, z, w - aperture - 0.078, 2.127, 0.094, panel, 0.26, 0, 'skin3')
      b.box(wall, 1.297, z * 1.083, w - aperture - 0.091, 0.251, 0.024, metal, 0.38, 0, 'mat3')
      b.box(side * (aperture + 0.002), 2.114, z, 0.053, 1.922, 0.194, rubber, 0.26)
      b.box(side * (aperture - 0.017), 2.117, z, 0.046, 1.936, 0.124, metal, 0.71)
      if (detail) {
        b.pole(side * (aperture + 0.065), 2.185, z + direction * 0.097, 0.037, 1.472, metal, 1.16)
        for (const y of [1.451, 2.919])
          b.pole(side * (aperture + 0.065), y, z + direction * 0.075, 0.062, 0.093, metal, 0.89, Math.PI / 2)
        b.box(wall + side * 0.058, 2.591, z * 1.099, 0.33, 0.768, 0.023, 0x34383a, 0.43)
        b.box(wall + side * 0.058, 2.595, z * 1.14, 0.321, 0.746, 0.034, 0xc5c8c9, 0.35, 0, 'skin3')
        b.box(wall + side * 0.084, 2.264, z * 1.18, 0.085, 0.174, 0.018, 0x616768, 0.59)
        b.box(wall + side * 0.079, 2.276, z * 1.21, 0.034, 0.124, 0.019, 0x9faaa9, 0.83)
        if (side === direction)
          b.box(wall + side * 0.058, 2.731, z * 1.18, 0.178, 0.28, 0.026, 0xffffff, 0.05, 0.14, 'intercom')
        b.box(
          wall + side * 0.042,
          2.059,
          z * 1.116,
          0.314,
          0.088,
          0.017,
          0xffffff,
          0,
          0.31,
          'number' + (direction > 0 ? car + 1 : car),
        )
        b.box(wall, 3.054, z * 1.104, w - aperture - 0.082, 0.051, 0.018, blue, 0.42)
      }
    }
  }
  for (const direction of [-1, 1]) {
    const z = direction * halfJoin
    b.box(0, 3.122, z, 1.587, 0.239, 0.151, 0xb5b6b1, 0.34, 0, 'skin3')
    b.box(0, 3.016, z, 1.544, 0.044, 0.193, rubber, 0.33)
    for (const side of [-1, 1])
      b.box(side * 0.735, 2.97, z, 0.227, 0.092, 0.162, 0x6d7275, 0.64, 0, '', 0, 0, -side * 0.799)
    b.box(0, 1.181, z, 1.526, 0.021, 0.082, metal, 0.84)
    b.box(0, 1.193, z, 1.438, 0.005, 0.023, 0xe8c441, 0.29)
    if (detail) {
      b.box(0, 3.109, z * 1.147, 1.21, 0.146, 0.019, 0x25272b, 0.41)
      b.box(0, 3.109, z * 1.175, 1.173, 0.098, 0.019, 0xffffff, 0.05, 0.11, 'stripeBar')
      b.box(
        0,
        1.179,
        direction * 0.937,
        0.713,
        0.005,
        0.242,
        0xffffff,
        0.131,
        0.063,
        'watchStep',
        0,
        direction === 1 ? 0 : Math.PI,
      )
    }
  }
  // A negative slide value outside the travel range of a door tells both
  // vertex shaders to interpolate the body poses at each deck segment.
  b.slide = -2
  const n = detail ? 14 : 6
  const step = (2 * halfJoin) / n
  for (let j = 0; j < n; j++) {
    const z = -halfJoin + step * (j + 0.5)
    const grey = j % 2 ? 0x36383b : 0x434549
    b.box(0, 1.139, z, 1.892, 0.079, step + 0.011, grey, 0.31)
    b.box(0, 3.066, z, 1.915, 0.123, step + 0.015, rubber, 0.32)
    if (detail) {
      b.box(0, 1.18, z, 1.532, 0.008, step - 0.003, 0x686d71, 0.71, 0, 'skin3')
      b.box(0, 1.185, z - step * 0.399, 1.521, 0.004, 0.012, 0x262627, 0.73)
      b.box(0, 3.004, z, 1.711, 0.041, 0.032, 0x55585c, 0.36)
      b.box(0, 2.982, z, 0.359, 0.013, step + 0.009, 0xc3c6c7, 0.41)
      b.box(0, 2.973, z, 0.304, 0.008, step + 0.008, 0xf6f8ff, 0, 1.23)
    }
    for (const side of [-1, 1]) {
      b.box(side * 0.941, 2.1, z, 0.284, 2.117, step + 0.014, rubber, 0.19)
      if (!soft) {
        b.box(side * 0.794, 2.098, z, 0.103, 1.885, step + 0.011, 0xc3c3bd, 0.176)
        b.box(side * 0.741, 1.233, z, 0.049, 0.156, step + 0.012, 0x28282c, 0.28)
        continue
      }
      b.box(side * 0.794, 2.098, z, 0.103, 1.885, step * 0.63, 0x46494c, 0.33)
      if (!detail) continue
      b.box(side * 0.743, 2.105, z, 0.022, 1.886, 0.018, 0x676b70, 0.38)
      b.pole(side * 0.694, 2.096, z, 0.038, step + 0.008, metal, 1.16, Math.PI / 2)
      b.box(side * 0.762, 1.311, z, 0.091, 0.28, step + 0.009, 0x505358, 0.39)
    }
  }
  b.slide = 0
  b.z = anchor
}
