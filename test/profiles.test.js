import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { weatherseal } from '../src/scene/profiles.js'

test('Rubber window trim is a closed ring with matching face and vertex normals on both sides', () => {
  const shape = weatherseal()
  const { position, normal, uv } = shape.attributes
  assert.equal(position.count, normal.count)
  assert.equal(position.count, uv.count)
  const edges = new Map()
  for (let i = 0; i < shape.index.count; i += 3) {
    const triangle = shape.index.array.subarray(i, i + 3)
    const [a, b, c] = Array.from(triangle, (k) => new Vector3().fromBufferAttribute(position, k))
    const direction = b.sub(a).cross(c.sub(a)).normalize()
    for (const [k, j] of triangle.entries()) {
      const norm = new Vector3().fromBufferAttribute(normal, j)
      assert.ok(Math.abs(norm.length() - 1) < 1e-5)
      assert.ok(direction.dot(norm) > 0)
      const other = triangle[(k + 1) % 3]
      const id = j + '-' + other
      assert.ok(!edges.has(id))
      edges.set(id, other + '-' + j)
    }
  }
  for (const mate of edges.values()) assert.ok(edges.has(mate))
  shape.computeBoundingBox()
  assert.ok(shape.boundingBox.max.z > 0.5)
  assert.ok(shape.boundingBox.min.z < -0.5)
})
