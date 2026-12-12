// The neighboring Brooklyn Bridge as seen from the south tracks of the
// Manhattan Bridge. Its support centroids come from OSM's pylon polygons.
// The stonework, cable profiles and lengths of the approaches are estimated.
export function brooklynBridge(b, piers, x, z, level) {
  const marks = piers?.['Brooklyn Bridge']
  if (marks?.length !== 2) return
  const [[mx, my], [nx, ny]] = marks
  const ax = mx * 1.81,
    az = my * 1.81,
    dx = (nx - mx) * 1.81,
    dz = (ny - my) * 1.81
  const distance = Math.hypot(ax + 0.5 * dx - x, az + 0.5 * dz - z)
  if (distance > (b.view.low ? 2200 : 2900)) return
  const span = Math.hypot(dx, dz)
  const ux = dx / span,
    uz = dz / span,
    angle = Math.atan2(-dz, dx)
  const stone = 0x978471,
    trim = 0xb6a68d,
    base = 0x695d52,
    steel = 0x594638,
    wire = 0x434349
  const height = 82.9,
    road = 40.7
  function box(t, y, v, w, h, d, col, tilt = 0, across = false, glow = 0) {
    b.box(
      ax + t * ux - v * uz,
      level + y,
      az + t * uz + v * ux,
      w,
      h,
      d,
      col,
      0,
      glow,
      'landmark',
      0,
      angle - (across ? Math.PI * 0.5 : 0),
      tilt,
    )
  }
  function cable(start, end, a, c, v, d, col) {
    box(
      (start + end) / 2,
      (a + c) / 2,
      v,
      Math.hypot(end - start, c - a) + 0.093,
      d,
      d,
      col,
      Math.atan2(c - a, end - start),
    )
  }
  // Deck, outer trusses and central promenade.
  box(span * 0.5, road - 1.39, 0, span + 746, 3.09, 24.8, steel)
  box(span * 0.5, road + 0.68, 0, span + 713, 1.51, 4.46, trim)
  for (const side of [-1, 1]) {
    box(span * 0.5, road + 0.538, side * 12.18, span + 734, 1.24, 0.493, base)
    box(span * 0.5, road - 2.64, side * 12.18, span + 734, 0.541, 0.676, trim)
    const support = side < 0 ? 0 : span
    const anchor = support + side * 300
    box(anchor, 15.434, 0, 44.31, 32.34, 36.84, stone)
    box(anchor, 31.34, 0, 46.28, 1.31, 38.77, trim)
    box(anchor, 35.74, 0, 36.81, 7.67, 32.81, base)
    for (const dir of [-1, 1]) {
      box(anchor, 40.112, dir * 14.38, 20.89, 8.491, 3.17, stone)
      box(anchor, 44.43, dir * 14.38, 21.644, 0.873, 3.612, trim)
    }
    // Flared foundations and an open pair of pointed arches.
    box(support, 6.6, 0, 22.13, 15.4, 43.68, base)
    box(support, 23.71, 0, 18.27, 27.42, 40.6, stone)
    box(support, 34.8, 0, 19.413, 2.515, 42.17, trim)
    for (const v of [-15, 0, 15]) {
      box(support, 53.54, v, 16.55, 34, 5.652, stone)
      box(support, 41.11, v, 17.39, 1.55, 6.01, trim)
      box(support, 62.41, v, 16.913, 1.577, 6.043, trim)
    }
    for (const m of [-1, 1]) {
      for (const q of [-1, 1]) {
        box(support, 67.682, m * 7.5 + q * 2.795, 11.035, 2.79, 16.55, stone, -q * 1.012, true)
      }
      for (const sign of [-1, 1]) {
        box(support, 64.59, m * 15 + sign * 1.933, 17.17, 11.3, 0.494, trim)
      }
    }
    box(support, 75.746, 0, 16.55, 12.38, 35.681, stone)
    box(support, 71.92, 0, 16.763, 0.988, 36.319, trim)
    box(support, 81.61, 0, 18.291, 1.92, 37.027, trim)
    for (const v of [-15, 0, 15]) box(support, 82.33, v, 19.427, 1.41, 6.785, trim)
    box(support, 88.044, 0, 0.205, 11.06, 0.213, wire)
  }
  function curve(t) {
    const peak = height - 0.512
    const d = Math.abs(t - span * 0.5)
    return d > span / 2
      ? peak - 43.67 * ((d - span / 2) / 295)
      : 45.32 + (peak - 45.32) * ((2 * d) / span) ** 2
  }
  const detail = distance < 990 && !b.view.low
  const spanCount = detail ? 94 : 51
  for (const v of detail ? [-13.266, -3.21, 3.21, 13.266] : [-13.266, 13.266]) {
    for (let i = 0; i < spanCount; i++) {
      const t = -294 + (i * (span + 588)) / spanCount
      const next = t + (span + 588) / spanCount
      const y = curve(t)
      cable(t, next, y, curve(next), v, 0.577, wire)
      if (y > road + 1.5) box(t, (y + road) * 0.5, v, 0.127, y - road, 0.145, wire)
    }
    for (const start of [0, span]) {
      for (const sign of [-1, 1]) {
        for (let k = 0; k < (detail ? 10 : 4); k++) {
          cable(start, start + sign * (33 + k * 12.34), height - 0.6, road + 1, v, 0.185, wire)
        }
      }
    }
  }
  if (detail) {
    for (let i = -34; i < 102; i++) {
      for (const side of [-1, 1])
        box(i * 7.548, road + 1.088, side * 12.16, 0.4, 0.721, 0.41, 0xffca89, 0, false, 0.82)
    }
  }
}
