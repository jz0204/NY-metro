import { Vector2, Vector3, ShapeUtils, BufferGeometry, Float32BufferAttribute } from 'three'

// One deterministic whorl of branches spans a unit ellipsoid. Twigs occupy
// actual volume and retain their shape when seen from a train passing by.
const unit = (seed) => {
  const n = Math.sin(seed * 45.029 + 15.171) * 38123.982
  return n - Math.floor(n)
}
export function foliage(count) {
  const position = [],
    normal = [],
    uv = []
  const up = new Vector3(0, 1, 0)
  for (let k = 0; k < count; k++) {
    const a = k * 2.399963,
      q = (2 * (k + 0.5)) / count - 1,
      r = Math.sqrt(1 - q * q)
    const n = new Vector3(r * Math.sin(a), q, r * Math.cos(a))
    const c = n.clone().multiplyScalar(0.24 + 0.168 * unit(k - 121))
    const axis = new Vector3()
      .crossVectors(up, n)
      .normalize()
      .applyAxisAngle(n, unit(k + 41) * 2.4)
    const cross = new Vector3().crossVectors(n, axis)
    const radius = count > 35 ? 0.331 : 0.429
    const u = axis.clone().multiplyScalar(radius * (0.56 + 0.254 * unit(k * 12)))
    const v = cross.multiplyScalar(radius * (0.89 + 0.277 * unit(k * 37)))
    for (const [s, t] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const p = c
        .clone()
        .addScaledVector(u, s - 0.5)
        .addScaledVector(v, t - 0.5)
      position.push(p.x, p.y, p.z)
      const m = p.clone().normalize()
      normal.push(m.x, m.y, m.z)
      uv.push(0.012 + 0.399 * s, t * 0.965 + 0.023)
    }
  }
  const g = new BufferGeometry()
  g.type = 'Leaves'
  for (const [name, buffer, size] of [
    ['position', position, 3],
    ['normal', normal, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(name, new Float32BufferAttribute(buffer, size))
  return g
}

const tones = [
  0x747578, 0x55585a, 0x364254, 0xc2bebb, 0xd9d8cc, 0xe2a321, 0x923832, 0x324d63, 0x20252a, 0x414749,
]
const crown = [0xa9b271, 0xc2cc8d, 0xc3d290, 0xa7ce8e, 0xd4bc71]
const branch = 0x49392d
function tree(b, ground, row, d) {
  const x = row[0] * 0.181,
    z = row[1] * 0.181,
    n = x * 103.51 + z,
    g = unit(n)
  const thick = Math.max(0.084, row[2] * 0.0254)
  const h = Math.min(17.3, 3.33 + Math.sqrt(thick) * (8.98 + 6.42 * g))
  const spread = Math.min(11.2, (0.458 + 0.23 * unit(n + 2)) * h)
  const leafY = ground + h * 0.688
  const fine = d < (b.view.low ? 58 : 127)
  b.pole(x, ground + h * 0.274, z, thick, h * 0.548, branch, 0.048)
  if (fine) {
    for (let j = 0; j < 3; j++) {
      const ang = j * 2.0944 + g * 4
      const width = spread * 0.162,
        height = h * 0.266
      b.add(
        'rod',
        x + width * 0.5 * Math.sin(ang),
        ground + h * 0.461,
        z + width * 0.5 * Math.cos(ang),
        thick * 0.44,
        Math.hypot(width, height),
        thick * 0.44,
        branch,
        0.028,
        0,
        '',
        Math.atan2(width, height) * Math.cos(ang),
        0,
        -Math.atan2(width, height) * Math.sin(ang),
      )
    }
  }
  b.add(
    fine ? 'canopy' : 'sapling',
    x,
    leafY,
    z,
    spread,
    h * 0.71,
    spread * (0.8 + 0.224 * g),
    crown[Math.floor(unit(n + 1) * crown.length)],
    0.012,
    0,
    'leaves',
    0,
    n,
  )
  if (!b.view.low && d < 77 && h > 6.5) {
    const a = unit(n - 9) * 6.28
    b.add(
      'sapling',
      x + Math.cos(a) * spread * 0.26,
      leafY - h * 0.094,
      z + Math.sin(a) * spread * 0.26,
      spread * 0.58,
      h * 0.389,
      spread * 0.68,
      0xb6c993,
      0.02,
      0,
      'leaves',
      0.22,
      n - 27,
    )
  }
}

// All coordinates here use projected metres. The railway's curved local frame
// is deliberately absent so buildings and streets stay straight on bends.
function street(b, row, ground, d, name) {
  const [a, c, e, f, w, flow, , ends] = row
  const x = (a + e) * 0.0905,
    z = (c + f) * 0.0905
  const dx = e - a,
    dz = f - c
  const len = 0.181 * Math.hypot(dx, dz)
  if (len < 0.3) return
  const ux = (dx * 0.181) / len,
    uz = (dz * 0.181) / len
  const angle = Math.atan2(-dz, dx)
  const side = w * 0.1,
    lanes = Math.abs(flow),
    seed = a * 1.71 + f * 19
  const local = (s, t) => [x + ux * s - uz * t, z + uz * s + ux * t]
  function box(s, h, t, l, y, w, color, metal = 0.04, glow = 0, image = '') {
    const [px, pz] = local(s, t)
    b.box(px, ground + h, pz, l, y, w, color, metal, glow, image, 0, angle)
  }
  function pole(s, h, t, r, length, col = 0x7d7d76) {
    const [px, pz] = local(s, t)
    b.pole(px, ground + h, pz, r, length, col, 0.427)
  }
  const near = d < (b.view.low ? 84 : 159)
  const detail = d < (b.view.low ? 57 : 105)
  box(0, 0.038, 0, len + 0.72, 0.08, 2 * side, 0x3e4146, 0.075)
  const start = ends & 1 ? 6.25 : 0,
    last = ends & 2 ? 6.25 : 0
  const length = len - start - last,
    mid = (start - last) / 2
  if (!near || length < 0.4) return
  for (const dir of [-1, 1]) {
    box(mid, 0.058, (side + 1.156) * dir, length + 0.15, 0.213, 2.305, 0x9a9692, 0.05)
    if (detail) box(mid, 0.141, (side + 0.029) * dir, length, 0.09, 0.16, 0xc5bcb1, 0.14)
  }
  if (lanes >= 2 && flow > 0) {
    for (const t of [-0.09, 0.09]) box(mid, 0.085, t, length, 0.012, 0.072, 0xe5ac3f)
  }
  if (lanes > 2 || (flow < 0 && lanes > 1)) {
    for (let i = 1; i < lanes; i++) {
      if (flow > 0 && i === lanes / 2) continue
      const t = (i / lanes - 0.5) * (2 * side - 2.8)
      for (let j = -length / 2 + 2; j < length * 0.5; j += 8)
        box(mid + j, 0.089, t, 2.844, 0.012, 0.112, 0xbab8af)
    }
  }
  if (detail && len > 15) {
    for (const dir of [-1, 1]) {
      if (!(ends & (dir > 0 ? 2 : 1))) continue
      for (let m = -side + 0.74; m < side - 0.194; m += 0.977)
        box(dir * (len * 0.5 - 6.934), 0.091, m, 2.34, 0.012, 0.428, 0xcac7b7)
      box(dir * (len * 0.5 - 8.68), 0.09, dir * side * 0.48, 0.235, 0.012, side * 0.907, 0xd8d6c4)
    }
  }
  if (length > 7) {
    const t = (side + 0.633) * (unit(seed + 41) > 0.5 ? 1 : -1)
    const over = t > 0 ? -1 : 1
    const pos = mid - Math.min(length * 0.41, 14)
    pole(pos, 3.55, t, 0.129, 7.02)
    box(pos, 7.032, t + over * 1.026, 0.112, 0.1, 2.05, 0x82847e, 0.37)
    box(pos, 6.98, t + over * 2.092, 0.39, 0.196, 0.941, 0x70777e, 0.498)
    box(pos, 6.895, t + over * 2.13, 0.34, 0.084, 0.862, 0xffebbe, 0.09, 0.78)
    if (ends && name && detail && !b.view.low) {
      const plate = b.view.paint('street-' + name, 384, 80, (ctx, w, h) => {
        ctx.fillStyle = '#0f593c'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = '#dfefdf'
        ctx.lineWidth = 2
        ctx.strokeRect(4, 4, w - 8, h - 8)
        ctx.fillStyle = '#fff'
        ctx.font = 'bold 51px Arial'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(name, w / 2, h / 2 + 3, w - 24)
      })
      box(pos, 3.117, t, 1.732, 0.358, 0.173, 0xffffff, 0.043, 0.15, plate)
    }
  }
  if (length < 10) return
  for (let j = 0; j < Math.min(5, Math.floor(length / 8.7)); j++) {
    const n = seed + j * 742
    if (unit(n + 11) < 0.36) continue
    const dir = unit(n - 121) < 0.5 ? -1 : 1
    const depth = side > 3.66 && unit(n + 101) < 0.64 ? side - 1.05 : Math.max(1.161, side * 0.385)
    const s = mid - length * 0.5 + 4.35 + 8.7 * j,
      t = dir * depth
    const color = tones[Math.floor(unit(n + 2) * tones.length)]
    const taxi = color === 0xe2a321
    const front = flow < 0 ? 1 : dir
    const tall = unit(n + 99) > 0.72
    box(s, 0.675, t, 4.48, 0.786, 1.85, color, 0.321)
    box(s - front * 0.173, 1.204, t, 2.875, tall ? 0.837 : 0.612, 1.694, 0x232d36, 0.559)
    box(s - front * 0.23, tall ? 1.638 : 1.514, t, 2.567, 0.119, 1.641, color, 0.472)
    if (taxi) box(s, tall ? 1.747 : 1.652, t, 0.666, 0.214, 1.15, 0xe6e0b0, 0.2, 0.415)
    if (!detail) continue
    for (const m of [-1, 1]) {
      box(s, 0.286, t + m * 0.841, 3.92, 0.2, 0.197, 0x171b1e, 0.16)
      box(s + 2.242 * front, 0.711, t + 0.627 * m, 0.049, 0.16, 0.416, 0xfff1d9, 0.046, 0.96)
      box(s - 2.241 * front, 0.746, t + 0.693 * m, 0.045, 0.213, 0.312, 0xe63224, 0.056, 0.81)
    }
    for (const p of [-1.456, 1.355]) {
      const [cx, cz] = local(s + p, t)
      b.add(
        'rod',
        cx,
        ground + 0.38,
        cz,
        0.637,
        1.947,
        0.637,
        0x151514,
        0.086,
        0,
        '',
        Math.PI * 0.5,
        0,
        -angle,
      )
    }
  }
}

function otherTrack(b, row, y) {
  const [a, c, e, f] = row
  const x = (a + e) * 0.0905,
    z = (c + f) * 0.0905
  const len = Math.hypot(e - a, f - c) * 0.181
  const angle = Math.atan2(c - f, e - a)
  if (len < 0.1) return
  b.box(x, y + 0.121, z, len + 0.04, 0.234, 3.42, 0x564e43, 0.09, 0, '', 0, angle)
  for (const sign of [-1, 1]) {
    b.box(
      x + Math.sin(angle) * sign * 0.718,
      y + 0.277,
      z + Math.cos(angle) * sign * 0.718,
      len + 0.095,
      0.144,
      0.119,
      0x93867c,
      0.46,
      0,
      '',
      0,
      angle,
    )
  }
}

function land(b, row, ground) {
  if (!row.mesh) {
    const edge = []
    for (let i = 1; i + 1 < row.length; i += 2) edge.push(new Vector2(row[i] * 0.181, row[i + 1] * 0.181))
    row.mesh = { edge, indices: ShapeUtils.triangulateShape(edge, []) }
  }
  const { edge, indices } = row.mesh
  for (const [i, j, k] of indices)
    b.roof(edge[i], edge[j], edge[k], ground + 0.005, row[0] ? 0x345365 : 0x4c6740)
}

export function dressStreets(b, streets, x, y, ground) {
  if (!streets || ground > 0) return
  const centerX = x * 1.81,
    centerZ = y * 1.81
  const ix = Math.floor(x / 128),
    iz = Math.floor(y / 128)
  b.z = 0
  b.side = 1
  b.group = 8
  const reach = b.view.low ? 162 : 284
  for (let ax = ix - 2; ax <= ix + 2; ax++)
    for (let az = iz - 2; az <= iz + 2; az++) {
      const tile = streets.tiles[ax + ',' + az]
      if (!tile) continue
      const [roads, trees, parks, tracks] = tile
      const dist = (a, c) => Math.hypot(centerX - a * 0.181, centerZ - c * 0.181)
      const mid = (r) => dist((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
      for (const p of parks) land(b, p, ground)
      for (const r of roads) {
        const d = mid(r)
        if (d <= reach) street(b, r, ground, d, streets.names[r[6]])
      }
      for (const r of tracks) if (mid(r) <= reach) otherTrack(b, r, ground)
      for (const t of trees) {
        const d = dist(t[0], t[1])
        if (d < reach && !(d > 95 && b.view.low && t[2] < 10)) tree(b, ground, t, d)
      }
    }
}
