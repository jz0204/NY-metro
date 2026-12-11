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

// A rubber sash with true openings, depth and radiused corners. Its back
// face is also modelled so the trim can be seen from the passenger seats.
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
