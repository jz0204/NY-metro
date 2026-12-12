import test from 'node:test'
import assert from 'node:assert/strict'
import { vaultProfile } from '../src/scene/profiles.js'
import { Vector3 } from 'three'

test('Arched ceilings and both sides of the ribs have consistent surface normals', () => {
  for (const kind of ['shell', 'rib', 'end']) {
    const g = vaultProfile(kind)
    const { position, normal, uv } = g.attributes
    assert.equal(position.count, normal.count)
    assert.equal(position.count, uv.count)
    assert.ok(position.count > 90)
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k))
      const n = b.sub(a).cross(c.sub(a)).normalize()
      assert.ok(n.dot(new Vector3().fromBufferAttribute(normal, i)) > 0.875)
    }
  }
})
