import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { demoTrain, order, prepare } from '../src/network.js'
import { Operation } from '../src/operation.js'
import { stationGain } from '../src/platform.js'
const unpack = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const data = prepare(unpack('network'), unpack('railway'))
function at(p, i, seconds = 0) {
  const train = demoTrain(p, i, seconds)
  return new Operation({ train, mode: 'ride', at: 0, explore: i, waitForTrain: seconds > 0 })
}
const flushing = data.byLine['7'].find((r) => r.stops.includes('723') && r.direction === 'N')
const gc = flushing.stops.indexOf('723')
const advance = (s, n) => {
  for (let i = 0; i < Math.round(n * 5); i++) s.advance(0.2)
}

test('Arrival and departure keep the observer fixed in station coordinates for all lines', () => {
  for (const line of order) {
    const p = data.byLine[line][0]
    const i = Math.floor(p.stops.length / 2)
    const s = at(p, i)
    const w = s.walker
    const station = w.platform
    assert.ok(w.outside && s.hold)
    w.z = s.spec.total * 0.39
    const z = w.localZ,
      x = w.x
    const stable = () => {
      assert.ok(Math.abs(w.localZ - z) < 1e-5, line + ' along')
      assert.ok(Math.abs(w.x - x) < 1e-5, line + ' across')
      assert.equal(w.platform.marker, station.marker)
      assert.equal(s.stationIndex, i)
    }
    assert.ok(s.lookForTrain())
    assert.ok(s.speed > 0 && !s.open)
    assert.ok(!w.board())
    stable()
    advance(s, 4)
    stable()
    advance(s, 40)
    assert.ok(!s.visit && w.canCross && s.hold, line + ' stopped')
    stable()
    if (s.last) {
      assert.ok(!s.letGo())
      continue
    }
    assert.ok(s.letGo())
    advance(s, 7)
    stable()
    assert.ok(!w.board() && s.speed > 0)
    advance(s, 60)
    stable()
    assert.equal(s.visit.kind, 'empty', line)
    assert.equal(stationGain(s), 0)
    assert.ok(!w.board())
    assert.equal(s.i, i + 1)
  }
})
test('Waiting uses the selected trip forecast and can skip to a physical approach', () => {
  const s = at(flushing, gc, 160)
  assert.equal(s.visit.kind, 'waiting')
  assert.ok(s.visit.wait > 130)
  const wait = s.visit.wait
  advance(s, 9)
  assert.ok(Math.abs(s.visit.wait - wait + 9) < 1e-5)
  s.paused = true
  advance(s, 15)
  assert.ok(Math.abs(s.visit.wait - wait + 9) < 1e-5)
  s.paused = false
  s.updateTraffic([{ ...demoTrain(flushing, gc, 201), live: true }], 9)
  assert.ok(s.visit.wait > 165)
  s.skipWait()
  assert.ok(s.speed > 0)
  const approachGain = stationGain(s)
  s.rate = 4
  advance(s, 9)
  assert.ok(stationGain(s) > approachGain)
  assert.ok(s.walker.board())
  assert.ok(!s.walker.outside)
  assert.equal(s.visit, null)
  s.switchMode()
  assert.equal(s.mode, 'drive')
})
test('The visit continues down to the fare gates even after the train departs', () => {
  const s = at(flushing, gc)
  const w = s.walker,
    hall = w.hall
  w.x = (w.platform.edge + hall.center) * w.platform.side
  w.z = hall.start - 1
  w.face(Math.PI)
  assert.ok(s.letGo())
  w.keys.add('KeyW')
  advance(s, 13)
  w.stop()
  assert.ok(w.atExit)
  assert.ok(w.eyeHeight > 6)
  assert.ok(!w.board())
  advance(s, 33)
  assert.ok(w.atExit && s.away)
  assert.ok(s.lookForTrain())
  advance(s, 38)
  assert.ok(w.atExit && w.canCross)
})
test('An originating train cannot arrive from a nonexistent previous stop', () => {
  const s = at(flushing, 0, 120)
  assert.ok(s.walker.canCross)
  assert.ok(!s.lookForTrain())
  assert.ok(s.letGo())
  advance(s, 4)
  assert.ok(!s.walker.board())
  s.reset(0)
  assert.equal(s.visit, null)
  assert.ok(s.open && s.aligned)
})

import { footPosition } from '../src/map.js'

test('The onboard map follows the person left on the platform', () => {
  const s = at(flushing, gc)
  const before = footPosition(s)
  s.letGo()
  advance(s, 53)
  const after = footPosition(s)
  assert.ok(Math.hypot(after[0] - before[0], after[1] - before[1]) < 0.001)
  assert.equal(after[2], before[2])
  s.walker.look(1, 0)
  assert.ok(Math.abs(footPosition(s)[2] - before[2] - 1) < 1e-5)
  s.reset(gc)
  assert.equal(footPosition(s), undefined)
})
