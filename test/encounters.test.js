import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { prepare, demoTrain, timedStops, stateAt } from '../src/network.js'
import { Operation } from '../src/operation.js'
import { adjacentTrains, encounters, islandBoarding } from '../src/encounters.js'
import { connectInfrastructure } from '../src/infrastructure.js'
import { carFrame, poses, positionCars } from '../src/scene/articulation.js'

const unpack = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const data = prepare({ ...unpack('network'), survey: unpack('survey') }, unpack('railway'))
connectInfrastructure(data)
function at(shape, id, time = 0) {
  const p = data.patterns.find((t) => t.shape === shape)
  assert.ok(p.stops.includes(id))
  return demoTrain(p, p.stops.indexOf(id), time)
}

test('A base timetable with one timing point gets a short door cycle and retains every arrival', () => {
  const input = [0, 0, 60, 60, 180, 200, 247, 247]
  const times = timedStops(input, 1000)
  assert.deepEqual(times, [1000, 1010, 1060, 1072, 1180, 1200, 1247, 1247])
  const train = at('A..S74R', 'A15')
  assert.equal(stateAt(train, 3).stopped, true)
  assert.equal(stateAt(train, 14).stopped, false)
})

test('Both directions of the D are visible from an A platform, with their own lengths and door sides', () => {
  const train = at('A..S74R', 'A15')
  const traffic = [at('D..S05R', 'A15'), at('D..N05R', 'A15')]
  const s = new Operation({ train, traffic, mode: 'ride', at: 5 })
  assert.equal(s.spec.model, 'R211A')
  assert.equal(s.contacts.length, 2)
  const [forward, other] = s.contacts
  assert.equal(forward.p.line, 'D')
  assert.equal(forward.spec.model, 'R68')
  assert.equal(forward.spec.cars, 8)
  assert.equal(forward.spec.length, 22.86)
  assert.ok(!forward.reverse && other.reverse)
  assert.equal(forward.side, 1)
  assert.equal(other.side, 1)
  assert.equal(other.side * (other.reverse ? -1 : 1), -forward.side)
  assert.ok(Math.abs(forward.lane - other.lane) > 3.6)
  assert.equal(forward.door, 1)
  assert.equal(other.door, 1)
  assert.notEqual(forward.slot, other.slot)
  s.traffic = [traffic[1]]
  s.encounter()
  assert.equal(s.contacts.length, 1)
  assert.equal(s.contacts[0].slot, other.slot)
  s.clock = traffic[1].times[other.index * 2 + 1] - 0.7
  s.encounter()
  assert.ok(Math.abs(s.contacts[0].door - 0.357) < 0.001)
  s.clock += 2
  s.encounter()
  assert.ok(s.contacts[0].speed > 0)
  assert.equal(s.contacts[0].door, 0)
})

test('Duplicate station forecasts, the selected train and completed trips cannot stack on one track', () => {
  const train = at('A..S74R', 'A15')
  const a = at('D..S05R', 'A15')
  const b = { ...a, id: 'another-D' }
  const done = at('D..N05R', 'A15', -50000)
  const chosen = adjacentTrains([a, b, done, train], train.p)
  assert.ok(!chosen.includes(train))
  const s = new Operation({ train, traffic: chosen, mode: 'drive', at: 4 })
  assert.equal(s.contacts.length, 1)
  assert.equal(s.contacts[0].train.id, a.id)
  s.clock = 80000
  assert.equal(encounters(s).length, 0)
})

test('Neighbouring car frames are independent of train length, direction and slot', () => {
  const track = at('A..S74R', 'A15')
  const s = new Operation({
    train: track,
    traffic: [at('D..S05R', 'A15'), at('D..N05R', 'A15')],
    mode: 'ride',
    at: 4,
  })
  const buf = poses()
  positionCars(buf, s.p, s.spec, s.d)
  const nose = carFrame(buf, s.spec, 0)
  for (const c of s.contacts) positionCars(buf, s.p, c.spec, c.at, c.reverse, c.slot)
  assert.deepEqual(carFrame(buf, s.spec, 0), nose)
  for (const c of s.contacts) {
    const a = carFrame(buf, c.spec, 0, [], c.reverse, c.slot)
    const b = carFrame(buf, c.spec, c.spec.length - 0.05, [], c.reverse, c.slot)
    assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - c.spec.length + 0.05) < 1e-5)
    const along = (a[0] - b[0]) * a[3] - (a[1] - b[1]) * a[2]
    assert.equal(along < 0, c.reverse)
  }
})

test('A long platform walk keeps the observer in the same place while a train runs in', () => {
  const pick = (dir) => data.byLine['7'].find((q) => q.direction === dir && q.stops.includes('723'))
  const train = at(pick('N').shape, '723')
  const other = at(pick('S').shape, '723')
  const s = new Operation({ train, traffic: [other], mode: 'ride', at: 4 })
  s.reset(s.i)
  s.walker.placeOutside(true)
  s.walker.z = 154
  const expected = s.d + s.spec.total / 2 - s.walker.z
  assert.ok(s.lookForTrain(65))
  s.clock = 4
  s.encounter()
  assert.ok(Math.abs(s.d + s.spec.total / 2 - s.walker.z - expected) < 1e-7)
  assert.equal(s.contacts[0].train.id, other.id)
})

test('Walk into an open car on the other edge of the same platform, facing into the car', () => {
  const pick = (dir) => data.byLine['7'].find((q) => q.direction === dir && q.stops.includes('723'))
  const train = at(pick('N').shape, '723')
  const other = at(pick('S').shape, '723')
  const s = new Operation({ train, traffic: [other], mode: 'ride', at: 4 })
  const w = s.walker
  w.placeOutside(true)
  const { side, width, edge } = w.platform
  w.x = side * (edge + width - 0.53)
  w.z = 2.32
  w.face((-side * Math.PI) / 2)
  assert.equal(islandBoarding(s), null)
  w.face((side * Math.PI) / 2)
  const passage = islandBoarding(s)
  assert.equal(passage?.train.id, other.id)
  assert.ok(Math.abs(passage.door - s.spec.total + 2.32) < 1e-6)
  w.keys.add('KeyW')
  w.update(0.31)
  assert.equal(s.boarding?.train.id, other.id)
  const next = new Operation({ train: other, boarding: s.boarding, mode: 'ride', at: 72 })
  assert.equal(next.clock, 4)
  assert.equal(next.p.direction, 'S')
  assert.equal(next.walker.car, next.spec.cars - 1)
  assert.equal(next.walker.area, 'car')
  assert.ok(next.walker.canCross)
  assert.ok(Math.sin(next.walker.yaw) * next.walker.platform.side < 0)
  s.clock = other.times[s.contacts[0].index * 2 + 1] - 0.5
  s.encounter()
  assert.equal(islandBoarding(s), null)
})

test('Boarding across an island never reaches a train on a separate platform', () => {
  const train = at('A..S74R', 'A15'),
    other = at('D..N05R', 'A15')
  const s = new Operation({ train, traffic: [other], mode: 'ride', at: 4 })
  const w = s.walker
  w.placeOutside(true)
  const { side, width, edge } = w.platform
  w.x = side * (edge + width - 0.53)
  w.z = 6
  w.face((side * Math.PI) / 2)
  assert.equal(s.contacts.length, 1)
  assert.equal(islandBoarding(s), null)
  w.keys.add('KeyW')
  w.update(0.62)
  assert.equal(w.area, 'platform')
  assert.ok(!s.boarding)
})
