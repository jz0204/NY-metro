import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

// Rolling stock uses profiles swept along the length of each car. The
// stainless shell rolls over towards the eaves, with no stepped box edges.
function surface(name) {
  const positions = [],
    uv = [],
    normals = []
  function tri(a, b, c, na, nb, nc) {
    const n = new Vector3()
      .crossVectors(new Vector3(...b).sub(new Vector3(...a)), new Vector3(...c).sub(new Vector3(...a)))
      .normalize()
      .toArray()
    for (const [p, v] of [
      [a, na],
      [b, nb],
      [c, nc],
    ]) {
      positions.push(...p)
      normals.push(...(v || n))
      uv.push(p[0] + 0.5, name === 'Crown' ? p[2] + 0.5 : p[1] + 0.5)
    }
  }
  return {
    tri,
    finish() {
      const g = new BufferGeometry()
      g.type = name
      for (const [part, buffer, count] of [
        ['position', positions, 3],
        ['normal', normals, 3],
        ['uv', uv, 2],
      ])
        g.setAttribute(part, new Float32BufferAttribute(buffer, count))
      return g
    },
  }
}

export function crown() {
  const g = surface('Crown'),
    rows = []
  for (let k = -10; k <= 10; k++) {
    const a = (k * Math.PI) / 20
    rows.push([0.5 * Math.sin(a), Math.cos(a) - 0.5, [2 * Math.sin(a), Math.cos(a), 0]])
  }
  for (let k = 1; k < rows.length; k++) {
    const [x, y, n] = rows[k - 1],
      [u, v, m] = rows[k]
    const a = [x, y, -0.5],
      b = [x, y, 0.5],
      c = [u, v, 0.5],
      d = [u, v, -0.5]
    g.tri(a, b, c, n, n, m)
    g.tri(a, c, d, n, m, m)
    g.tri(a, d, [0, -0.5, -0.5])
    g.tri(c, b, [0, -0.5, 0.5])
  }
  g.tri([-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5])
  g.tri([-0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5])
  return g.finish()
}

// Punched panel around an opening. Both sides are visible to the player.
export function sash() {
  const g = surface('Sash'),
    rings = []
  for (let i = 0; i < 4; i++) {
    const sx = i === 0 || i === 3 ? 1 : -1,
      sy = i < 2 ? 1 : -1
    for (let k = 0; k <= 5; k++) {
      const a = ((i + k / 5) * Math.PI) / 2
      const x = 0.384 * sx + 0.082 * Math.cos(a),
        y = 0.348 * sy + 0.103 * Math.sin(a)
      const row = [0.5 * sx, 0.5 * sy]
      rings.push([row, [x, y]])
    }
  }
  for (let i = 0; i < rings.length; i++) {
    const [[x, y], [a, b]] = rings[i],
      [[u, v], [c, d]] = rings[(i + 1) % rings.length]
    for (const s of [-0.5, 0.5]) {
      const m = [x, y, s],
        n = [u, v, s],
        p = [a, b, s],
        q = [c, d, s]
      if (s > 0) {
        if (x !== u || y !== v) g.tri(m, n, q)
        g.tri(m, q, p)
      } else {
        if (x !== u || y !== v) g.tri(m, q, n)
        g.tri(m, p, q)
      }
    }
    g.tri([a, b, 0.5], [c, d, 0.5], [c, d, -0.5])
    g.tri([a, b, 0.5], [c, d, -0.5], [a, b, -0.5])
  }
  return g.finish()
}

// Two rounded lips separated by a small groove in the rubber. The outer
// edge overlaps the punched skin, the inner return wraps through the hole.
// Both faces use the same profile so it works on both sides of the train.
export function weatherseal() {
  const lip = [
    [0.503, 0.513, 0.407],
    [0.503, 0.513, 0.506],
    [0.498, 0.502, 0.588],
    [0.484, 0.482, 0.611],
    [0.479, 0.476, 0.569],
    [0.473, 0.463, 0.616],
    [0.46, 0.444, 0.595],
    [0.454, 0.433, 0.512],
    [0.454, 0.433, 0.396],
  ]
  const section = [
    ...lip,
    ...lip
      .slice()
      .reverse()
      .map(([x, y, z]) => [x, y, -z]),
  ]
  const points = [],
    normals = [],
    uv = [],
    indices = []
  const steps = 5,
    rings = 4 * (steps + 1)
  for (let row = 0; row < section.length; row++) {
    const [dx, dy, z] = section[row]
    const before = section[(row + section.length - 1) % section.length]
    const after = section[(row + 1) % section.length]
    for (let i = 0; i < rings; i++) {
      const quadrant = Math.floor(i / (steps + 1))
      const a = (quadrant + (i % (steps + 1)) / steps) * Math.PI * 0.5
      const cx = Math.cos(a),
        cy = Math.sin(a)
      const rx = dx - 0.384,
        ry = dy - 0.348
      const x = (quadrant === 0 || quadrant === 3 ? 0.384 : -0.384) + cx * rx
      const y = (quadrant < 2 ? 0.348 : -0.348) + cy * ry
      points.push(x, y, z)
      const along = new Vector3(-rx * cy, ry * cx, 0)
      const tangent = ([u, v, w]) => new Vector3(cx * (u - dx), cy * (v - dy), w - z).normalize()
      const across = tangent(after).sub(tangent(before))
      normals.push(...along.cross(across).normalize().toArray())
      uv.push(x + 0.5, y + 0.5)
      const p = row * rings + i,
        q = row * rings + ((i + 1) % rings)
      const u = (p + rings) % (rings * section.length),
        v = (q + rings) % (rings * section.length)
      indices.push(p, q, u, u, q, v)
    }
  }
  const shape = new BufferGeometry()
  shape.type = 'Weatherseal'
  shape.setAttribute('position', new Float32BufferAttribute(points, 3))
  shape.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  shape.setIndex(indices)
  return shape
}

// This sweep uses inward-facing triangles. The cylindrical UV seam is
// placed under the rail bed, out of view from the driver's windshield.
export function tube(flange) {
  const g = surface(flange ? 'Flange' : 'Lining'),
    n = 40
  const p = (r, t, z) => [r * Math.sin(t), -r * Math.cos(t), z]
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n,
      b = ((i + 1) * Math.PI * 2) / n
    const r = flange ? 0.479 : 0.5
    const l = p(r, a, -0.5),
      u = p(r, a, 0.5),
      v = p(r, b, 0.5),
      m = p(r, b, -0.5)
    const na = p(-1, a, 0),
      nb = p(-1, b, 0)
    g.tri(l, u, v, na, na, nb)
    g.tri(l, v, m, na, nb, nb)
    if (flange) {
      const q = p(0.502, a, 0.5),
        s = p(0.502, b, 0.5),
        k = p(0.502, a, -0.5),
        j = p(0.502, b, -0.5)
      g.tri(u, q, s)
      g.tri(u, s, v)
      g.tri(m, j, k)
      g.tri(m, k, l)
    }
  }
  const shape = g.finish(),
    uv = shape.attributes.uv
  if (!flange) {
    for (let i = 0; i < n; i++) {
      const x = i / n,
        y = (i + 1) / n
      uv.array.set([x, 0, x, 1, y, 1, x, 0, y, 1, y, 0], i * 12)
    }
  }
  return shape
}

// Moulded seat pans. The polyline is an actual section in metres through
// the turned-down lip, dipped seat, lumbar radius and rolled top edge.
// A car with individual buckets has deeper transverse contours. The width
// of one place, along z, is scaled to the available bay in the car.
export function seatPan(bucket) {
  const outline = [
    [-0.232, -0.095],
    [-0.251, -0.074],
    [-0.251, -0.036],
    [-0.244, -0.012],
    [-0.228, 0.007],
    [-0.193, 0.015],
    [-0.123, 0.009],
    [-0.035, -0.002],
    [0.036, -0.003],
    [0.078, 0.006],
    [0.098, 0.019],
    [0.111, 0.041],
    [0.119, 0.077],
    [0.116, 0.128],
    [0.122, 0.184],
    [0.144, 0.265],
    [0.163, 0.354],
    [0.171, 0.391],
    [0.177, 0.405],
    [0.192, 0.415],
    [0.211, 0.414],
    [0.219, 0.402],
    [0.219, 0.379],
    [0.194, 0.177],
    [0.185, -0.057],
    [0.163, -0.089],
    [0.079, -0.1],
    [-0.128, -0.087],
  ]
  const slices = bucket
    ? [-0.5, -0.49, -0.463, -0.404, -0.32, -0.18, 0, 0.18, 0.32, 0.404, 0.463, 0.49, 0.5]
    : [-0.5, -0.492, -0.478, -0.464, -0.38, 0, 0.38, 0.464, 0.478, 0.492, 0.5]
  const points = [],
    normals = [],
    tex = [],
    indices = []
  const n = outline.length
  for (const z of slices) {
    const fall = Math.min(1, Math.max(0, 1 - Math.pow(2 * z, 2)))
    const groove = Math.max(0, Math.abs(z) - 0.478) / 0.022
    for (let j = 0; j < n; j++) {
      const [x, y] = outline[j]
      const top = j >= 3 && j < 14
      const back = j >= 10 && j <= 20
      const scoop = bucket ? 0.029 * fall * fall - 0.009 : 0.0032 * fall + 0.004 * groove
      const u = x + (back ? scoop : 0) + (j < 7 || j > 25 ? 0.002 * groove : 0)
      const v = y - (top ? scoop : 0) + (j >= 17 && j <= 21 && bucket ? 0.02 * fall : 0)
      points.push(new Vector3(u, v, z))
      tex.push(z + 0.5, j / n)
    }
  }
  for (let k = 0; k < slices.length; k++) {
    for (let j = 0; j < n; j++) {
      const index = k * n + j
      const prev = k * n + ((j + n - 1) % n),
        next = k * n + ((j + 1) % n)
      const cross = points[next].clone().sub(points[prev])
      const along = points[Math.min(k + 1, slices.length - 1) * n + j]
        .clone()
        .sub(points[Math.max(0, k - 1) * n + j])
      normals.push(...along.cross(cross).normalize().toArray())
      if (k < slices.length - 1) indices.push(index, index + n, next, next, index + n, next + n)
    }
  }
  // A thin return closes the pan behind the stainless end plate.
  for (const i of [0, slices.length - 1]) {
    const edge = points.length
    for (let j = 0; j < n; j++) {
      points.push(points[i * n + j])
      normals.push(0, 0, i ? 1 : -1)
      tex.push(i ? 1 : 0, j / n)
    }
    for (let j = 1; j < n - 1; j++) {
      const a = edge + 10,
        b = edge + ((10 + j) % n),
        c = edge + ((11 + j) % n)
      if (i) indices.push(a, c, b)
      else indices.push(a, b, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.type = bucket ? 'BucketSeat' : 'BenchSeat'
  geometry.setFromPoints(points)
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(tex, 2))
  geometry.setIndex(indices)
  return geometry
}

// Half-ellipse, with inward normals for the soffit. Separate return faces on
// the ribs keep the lip visible from both directions down the platform.
export function vaultProfile(kind) {
  const n = 32,
    positions = [],
    normals = [],
    uv = []
  const add = (p, normal, u, v) => {
    positions.push(...p)
    normals.push(...normal)
    uv.push(u, v)
  }
  const thickness = kind === 'rib' ? 0.052 : 0
  for (let k = 0; k < n; k++) {
    const row = (j) => {
      const a = (j / n - 0.5) * Math.PI,
        x = 0.5 * Math.sin(a),
        y = Math.cos(a)
      const p = [x, y - 0.5],
        q = [x * (1 - thickness * 0.48), y * (1 - thickness) - 0.5]
      return { p, q, normal: [-2 * Math.sin(a), -Math.cos(a), 0], u: (j * 3) / n }
    }
    const a = row(k),
      b = row(k + 1)
    if (kind !== 'end') {
      for (const [r, t] of [
        [a, 0],
        [b, 0],
        [b, 1],
        [a, 0],
        [b, 1],
        [a, 1],
      ]) {
        add([...r.q, t - 0.5], r.normal, r.u, t)
      }
    }
    for (const z of [-0.5, 0.5]) {
      const topA = a.p,
        topB = b.p
      const bottomA = kind === 'end' ? [0, -0.5] : a.q
      const bottomB = kind === 'end' ? [0, -0.5] : b.q
      if (kind === 'shell') continue
      const order = [topA, bottomA, topB]
      if (kind === 'rib') order.push(topB, bottomA, bottomB)
      if (z < 0) order.reverse()
      for (const p of order) add([...p, z], [0, 0, z * 2], p[0] + 0.5, p[1] + 0.5)
    }
  }
  const g = new BufferGeometry()
  g.type = 'Vault' + kind
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return g
}
