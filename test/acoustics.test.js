import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { traction, bend, ears, impacts } from '../src/acoustics.js'
import { order, stock, prepare, demoTrain } from '../src/network.js'
import { vehicleSpec, Operation } from '../src/operation.js'

test('All equipment has stable traction and braking tones, including zero speed', () => {
  for (const line of order) {
    const [model] = stock(line)
    for (const v of [0, 0.02, 1, 4, 6, 12, 16, 24.6])
      for (const effort of [-1, -0.5, 0, 0.5, 1]) {
        const t = traction(model, v, effort)
        for (const n of Object.values(t)) assert.ok(typeof n === 'boolean' || Number.isFinite(n))
        assert.equal(t.ac, !/^R(46|62|68)/.test(model))
        assert.ok(t.roll >= 0 && t.roll <= 1)
        if (v === 0 || effort === 0) assert.equal(t.torque, 0)
        if (v > 0) assert.equal(t.brake > 0, effort < 0)
        if (!t.ac) assert.equal(t.carrier, 0)
      }
  }
  assert.notEqual(traction('R188', 6, 1).carrier, traction('R211A', 6, 1).carrier)
  assert.ok(traction('R142', 3.4, 1).carrier > traction('R142', 3.9, 1).carrier)
})

test('Rail clicks follow individual modelled axles, independent of rendering rate', () => {
  const spec = vehicleSpec('7'),
    axle = 1.45
  const at = 150 * 39 * 0.3048 - spec.total * 0.5 + axle
  const all = impacts(spec, at - 1, at + 8, 1, 0.45)
  const front = all.filter((e) => e.z < 4)
  assert.equal(front[0].variant, 150 & 3)
  assert.ok(Math.abs(front[0].z - axle) < 1e-6)
  assert.ok(Math.abs(front[0].dt - 0.05) < 1e-6)
  assert.ok(Math.abs(front[1].dt - front[0].dt - 1.82 / 20) < 1e-6)
  const split = Array.from({ length: 9 }, (_, i) => impacts(spec, at - 1 + i, at + i, 1, 0.05)).flat()
  assert.deepEqual(
    split.map((e) => [e.z, e.variant]),
    all.map((e) => [e.z, e.variant]),
  )
  assert.ok(all.every((e) => e.weight > 0 && e.weight <= 1 && e.dt >= 0 && e.dt <= 0.45))
  assert.equal(impacts(spec, 0, 0, 1, 0.2).length, 0)
  assert.equal(impacts(spec, 0, 250, 1, 0.2).length, 0)
  assert.equal(impacts(spec, 0, 10, -47, 0.3).length, 0)
})

test('A near-straight western bearing across the pi boundary does not squeal', () => {
  const p = {
    meters: [0, 16, 32],
    path: [
      [10, 0],
      [0, 0.01],
      [-10, 0],
    ],
  }
  assert.ok(Math.abs(bend(p, 16)) < 0.0002)
  p.path[1] = [0, 1]
  assert.ok(Math.abs(bend(p, 16)) > 0.01)
})

test('A listener can turn toward and away from a door and hear the hall open up', () => {
  const read = (n) => JSON.parse(gunzipSync(readFileSync('public/' + n + '.gz')))
  const data = prepare(read('network'), read('railway'))
  const p = data.byLine['7'].find((p) => p.direction === 'N' && p.stops.includes('723'))
  const i = p.stops.indexOf('723')
  const s = new Operation({ train: demoTrain(p, i, 0), at: 0, mode: 'ride' })
  s.reset(i)
  s.door = 0
  const interior = ears(s)
  assert.equal(interior.sky, false)
  assert.ok(interior.pan(1.32, s.walker.z) > 0)
  s.walker.face(Math.PI)
  assert.ok(ears(s).pan(1.32, s.walker.z) < 0)
  s.door = 1
  assert.ok(s.walker.placeOutside(true))
  const exterior = ears(s)
  assert.ok(exterior.filter > interior.filter)
  assert.ok(exterior.reverb > interior.reverb)
  s.walker.area = 'stairs'
  assert.ok(ears(s).filter < interior.filter)
})

test('The portable Foley sheet has 22 non-clipping, non-overlapping PCM cues', () => {
  const wav = readFileSync('public/transit.wav')
  const cues = JSON.parse(readFileSync('src/foley.json'))
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(24), 32000)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(Object.keys(cues).length, 22)
  let last = 0
  for (const [start, length] of Object.values(cues)) {
    assert.ok(start >= last)
    const end = 44 + Math.round(64000 * (start + length))
    assert.ok(end <= wav.length)
    let peak = 0
    for (let k = 44 + Math.round(64000 * start); k < end; k += 2)
      peak = Math.max(peak, Math.abs(wav.readInt16LE(k)))
    assert.ok(peak > 30000 && peak < 32000)
    last = start + length
  }
})
