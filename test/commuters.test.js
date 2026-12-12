import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { PersonRig, unpackRiders, footfall, boneFloats, jointCount } from '../src/riders.js'
import { Crowd, seatingPlan, exchange } from '../src/crowd.js'
import { prepare, order, demoTrain } from '../src/network.js'
import { Operation, vehicleSpec } from '../src/operation.js'
import { placesInCar, doorPositions } from '../src/seating.js'
import { connectInfrastructure } from '../src/infrastructure.js'

const load = (name) => gunzipSync(readFileSync('public/' + name + '.gz'))
const json = (name) => JSON.parse(load(name))
const bytes = load('commuters')
const models = unpackRiders(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
const data = prepare({ ...json('network'), survey: json('survey') }, json('railway'))
connectInfrastructure(data)
const start = 1765630800

test('Every fitted commuter has distinct near and far meshes with valid bone and texture assignments', () => {
  assert.equal(models.length, 8)
  for (const model of models) {
    const n = model.position.length / 3
    assert.ok(n > 3000 && n < 10000)
    assert.equal(model.uv.length, n * 2)
    assert.equal(model.weight.length, n * 2)
    assert.equal(model.normalShade.length, n * 4)
    assert.equal(model.joints.length, jointCount)
    for (const v of model.joints) assert.ok(v.toArray().every(Number.isFinite))
    assert.ok(model.indices[0].length > model.indices[1].length)
    for (const a of model.indices) {
      assert.ok(a.length > 3000 && a.length < 32000)
      assert.ok(a.every((i) => i < n))
    }
    for (let j = 0; j < n; j++) {
      assert.ok(model.weight[j * 2] + model.weight[j * 2 + 1] <= 256)
      for (let k = 0; k < 3; k++) assert.ok(model.jointsPart[4 * j + k] < jointCount)
    }
  }
})

test('A full stride plants a foot, swings it forward and preserves each limb length', () => {
  const a = footfall(0.08, new Vector3()),
    b = footfall(0.47, new Vector3())
  assert.equal(a.x, 0)
  assert.equal(b.x, 0)
  assert.ok(Math.abs(b.y - a.y + (0.47 - 0.08) * 1.35) < 1e-8)
  assert.ok(footfall(0.782, a).x > 0.09)
  const palette = new Float32Array(boneFloats)
  for (const model of models) {
    const rig = new PersonRig(model.joints)
    for (let step = 0; step <= 32; step++) {
      const sit = step <= 20 ? 0 : (step - 20) / 12
      rig.pose({ sit, walk: +!sit, travel: step * 0.073, seed: 0.47, read: sit }, step * 0.08, palette)
      assert.ok(palette.every(Number.isFinite))
      for (const bone of rig.bones) assert.ok(Math.abs(bone.determinant() - 1) < 0.00001)
      for (const i of [4, 5, 7, 8, 10, 11, 13, 14]) {
        const pivot = model.joints[i + 1]
        const from = pivot.clone().applyMatrix4(rig.bones[i])
        const to = pivot.clone().applyMatrix4(rig.bones[i + 1])
        assert.ok(from.distanceTo(to) < 1e-5)
      }
    }
  }
})

test('Every train uses matched door centres for boarding and real seat positions for sitting', () => {
  for (const key of order) {
    const spec = vehicleSpec(key),
      places = placesInCar(spec),
      doors = doorPositions(spec)
    for (const bay of seatingPlan(spec))
      for (const sign of [-1, 1])
        for (const direction of [-1, 1]) {
          const person = (t) => exchange(bay, 0, sign, direction, t, 341)
          const waiting = person(-10)
          assert.ok(!waiting.inside && Math.abs(waiting.x) > spec.width * 0.5 + 0.8)
          assert.equal(waiting.walk, 0)
          assert.equal(waiting.sit, 0)
          for (let frame = 0; frame <= 157; frame++) {
            const a = person(frame / 24)
            if (Math.abs(Math.abs(a.x) - spec.width / 2) < 0.36) assert.ok(doors.includes(a.z))
            assert.ok(a.y >= 1.102 && a.y <= 1.178)
            assert.ok(a.sit >= 0 && a.sit <= 1)
            if (a.sit > 0) assert.equal(a.inside, true)
          }
          const seated = person(8)
          assert.ok(seated.inside && seated.sit === 1)
          assert.ok(places.some((p) => Math.abs(p.x - seated.x) < 0.005 && Math.abs(p.z - seated.z) < 0.002))
        }
  }
})

function setup(p, idx = 1) {
  const s = new Operation({ train: demoTrain(p, idx, start), at: start, mode: 'ride', explore: idx })
  return [s, new Crowd(s, data.passingStops(p))]
}
const observer = (s) => [s.walker.x, s.walker.eyeHeight, s.walker.z, s.walker.yaw]

test('Sample beginning, middle and terminal platforms on every pattern in both crowd densities', () => {
  const used = new Set()
  for (const p of data.patterns) {
    const [s, c] = setup(p)
    for (const i of [0, Math.floor(p.stops.length / 2), p.stops.length - 1]) {
      s.reset(i)
      s.walker.placeOutside(true)
      const eye = observer(s)
      for (const seconds of [0, 1.6, 3.5, 8]) {
        s.clock = s.train.times[i * 2] + seconds
        for (const low of [false, true]) {
          const group = c.list(eye, 'auto', low)
          assert.ok(group.length > 0 && group.length <= (low ? 13 : 41))
          for (const a of group) {
            used.add(a.model)
            assert.ok([a.x, a.y, a.z, a.yaw, a.walk, a.sit, a.travel, a.range].every(Number.isFinite))
            assert.ok(a.range > 0.38)
            if (a.inside) assert.ok(Math.abs(a.x) < s.spec.width * 0.5 + 0.058)
          }
        }
      }
    }
  }
  assert.equal(used.size, models.length)
})

test('Waiting, crossing, pausing, occupying a seat and disabling commuters leave player control intact', () => {
  const [s, c] = setup(
    data.byLine['7'].find((p) => p.direction === 'N' && p.stops.includes('723')),
    3,
  )
  assert.ok(s.lookForTrain(47))
  const group = () => c.list(observer(s), 'regular', false)
  assert.ok(group().every((a) => !a.inside))
  assert.equal(c.doors(), -1)
  s.skipWait()
  for (let v = 0; v < 80 && !s.open; v++) s.advance(0.5)
  assert.ok(s.open)
  s.advance(2)
  assert.equal(c.doors(), 0)
  s.advance(1.21)
  const moving = group()
  assert.ok(moving.some((a) => a.duration && a.walk > 0.65))
  s.paused = true
  s.advance(20)
  assert.deepEqual(group(), moving)
  s.paused = false
  s.advance(6)
  assert.ok(s.walker.board())
  const next = group().find((a) => a.sit === 1 && a.inside && a.z < s.spec.length)
  assert.ok(next)
  s.walker.seat(next)
  assert.ok(s.walker.sitting)
  assert.ok(!group().some((a) => a.range < 0.5))
  assert.deepEqual(c.list(observer(s), 'off', true), [])
})
