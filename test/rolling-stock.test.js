import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { r211Shapes, r211Face, doorLamps } from '../src/scene/r211.js'
import { gangway } from '../src/scene/gangway.js'
import { vehicleSpec } from '../src/consist.js'

function collect({ car = 4041, reverse = false, visitor = false } = {}) {
  const parts = []
  return {
    reverse,
    visitor,
    parts,
    z: 0,
    slide: 0,
    view: { numbers: [car] },
    add(shape, x, y, z, width, height, depth, color, metal = 0, light = 0, image = '') {
      assert.ok(Number.isFinite(x + y + z + width + height + depth + color + metal + light), shape)
      assert.ok(width > 0 && height > 0 && depth > 0, shape)
      parts.push({ shape, x, y, z, width, height, depth, color, image, light, slide: this.slide })
    },
    box(...args) {
      this.add('box', ...args)
    },
    round(...args) {
      this.add('round', ...args)
    },
    pole(x, y, z, w, h, c = 0, m = 0) {
      this.add('rod', x, y, z, w, h, w, c, m)
    },
    disc(x, y, z, w, c, l, m, d = 0.016) {
      this.add('disk', x, y, z, w, w, d, c, m, l)
    },
  }
}

test('The three layers of the R211 front leave real openings for both windscreens', () => {
  const batch = collect()
  r211Face(batch, 1.52)
  const shells = batch.parts.filter((t) => r211Shapes[t.shape])
  assert.equal(shells.length, 3)
  const cameraRay = new T.Raycaster()
  for (const shape of shells) {
    const geo = r211Shapes[shape.shape]
    assert.ok(geo.attributes.normal.array.every(Number.isFinite))
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }))
    mesh.position.set(shape.x, shape.y, shape.z)
    mesh.scale.set(shape.width, shape.height, shape.depth)
    mesh.updateMatrixWorld()
    const hits = (x, y) => {
      cameraRay.set(new T.Vector3(x, y, 0.8), new T.Vector3(0, 0, -1))
      return cameraRay.intersectObject(mesh).length
    }
    for (const x of [0.61, 0.827, 1.08, 1.25, -0.934])
      for (const h of [2.36, 2.72, 2.99]) assert.equal(hits(x, h), 0, [shape.shape, x, h].join('/'))
    if (shape.shape === 'gasket') assert.ok(hits(0.51, 2.65) > 0)
    else assert.ok(hits(0, 2.65) > 0)
  }
  assert.ok(batch.parts.find((t) => t.image === 'disc').x < 0)
  assert.ok(batch.parts.find((t) => t.image === 'terminus').y > 3)
  assert.equal(batch.parts.filter((t) => t.slide === 3).length, 3)
  for (const configuration of [{ reverse: true }, { visitor: true }]) {
    const other = collect(configuration)
    r211Face(other, 1.52)
    assert.ok(other.parts.every((t) => t.slide !== 3))
  }
})

test('R211 jamb indicators use the door state on both sides', () => {
  const b = collect()
  for (const side of [-1, 1]) doorLamps(b, 1.52, side, 2.32)
  assert.equal(b.parts.filter((t) => t.image === 'threshold').length, 2)
  const leds = b.parts.filter((t) => t.light === -11)
  for (const side of [-1, 1])
    for (const jamb of [-1, 1]) {
      const rows = leds.filter((t) => side * t.x > 0 && jamb * (t.z - 2.32) > 0)
      assert.equal(new Set(rows.map((t) => t.y)).size, 7)
    }
})
test('Both R211T connector styles leave a clear central walking path', () => {
  for (const car of [4040, 4055]) {
    const b = collect({ car })
    const spec = vehicleSpec('G')
    gangway(b, spec.width / 2, spec.length, 0, true)
    assert.equal(b.z, 0)
    assert.equal(b.slide, 0)
    const flexible = b.parts.filter((t) => t.slide === -2)
    assert.ok(flexible.length > 40)
    for (const part of flexible.filter((t) => t.y > 1.23 && t.y < 2.963)) {
      assert.ok(Math.abs(part.x) - part.width * 0.5 > 0.654, 'passage width')
    }
    assert.equal(b.parts.filter((t) => t.image === 'watchStep').length, 2)
  }
})

test('End fittings follow the assigned fleet and all cab sight lines remain open', async () => {
  const { trainFace, endShapes } = await import('../src/scene/ends.js')
  const { order } = await import('../src/network.js')
  for (const line of order) {
    const spec = vehicleSpec(line)
    const b = collect()
    b.equipment = spec
    trainFace(b, spec.width * 0.5)
    const route = b.parts.find((p) => p.image === 'disc')
    assert.ok(route, line)
    const modern = /^R(14|16|17|18)/.test(spec.model)
    if (modern) assert.ok(route.y > 3.2 && route.x === 0, line)
    else assert.ok(route.x < 0 && route.y < 2.98, line)
    if (!spec.model.startsWith('R211')) {
      const lamps = b.parts.filter((p) => p.shape === 'disk' && p.light >= 1.16)
      assert.equal(lamps.length, 2, line)
      if (spec.width < 3 && modern)
        assert.ok(b.parts.some((p) => p.color === 0xbc213e || p.color === 0x8f1730))
      if (/^R(62|68)/.test(spec.model)) assert.ok(lamps.every((p) => p.y < 1.55))
      if (spec.model === 'R46') assert.ok(lamps.every((p) => p.y > 1.7))
    }
    for (const part of b.parts.filter((p) => endShapes[p.shape])) {
      const geo = endShapes[part.shape]
      const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }))
      mesh.position.set(part.x, part.y, part.z)
      mesh.scale.set(part.width, part.height, part.depth)
      mesh.updateMatrixWorld()
      for (const x of [0.645, 0.748, 1.097])
        for (const y of [2.26, 2.624, 2.88]) {
          const r = new T.Raycaster(new T.Vector3(x, y, 0.615), new T.Vector3(0, 0, -1))
          assert.equal(r.intersectObject(mesh).length, 0, spec.model + ' at ' + [x, y].join(','))
        }
    }
  }
})
