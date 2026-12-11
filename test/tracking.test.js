import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { demoTrain, prepare, stateAt, point } from '../src/network.js'
import { Operation } from '../src/operation.js'
import { approachSpeed, nextForecast, arrivalsAt } from '../src/tracking.js'
import { MetroMap } from '../src/map.js'
const load = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const data = prepare(load('network'), load('railway'))
const p = data.byLine[7].find(
  (p) => p.direction === 'N' && p.stops.includes('723') && p.stops.includes('721'),
)
const i = p.stops.indexOf('723')
function service(time = 1000) {
  return { ...demoTrain(p, i, time), id: '110950_7..N', live: true, demo: false }
}
function operation(mode = 'ride') {
  const train = service()
  train.times[i * 2 + 1] = 1012
  return new Operation({ train, at: 1000, mode })
}

test('Revised forecasts change pacing, without snapping position or touching driver inputs', () => {
  const sim = operation()
  const original = sim.d
  const later = service()
  later.times[later.p.stops.indexOf('721') * 2] += 45
  later.times[later.p.stops.indexOf('721') * 2 + 1] += 45
  later.times[i * 2 + 1] = 1020
  sim.updateTraffic([later], 1001)
  assert.equal(sim.d, original)
  assert.ok(sim.following)
  assert.equal(nextForecast(sim.report, sim).departure, 1020)
  assert.equal(sim.dwell, 18.04)
  sim.advance(12)
  assert.ok(sim.open)
  sim.advance(10)
  assert.ok(sim.speed > 0)
  assert.equal(nextForecast(sim.report, sim).arrival, later.times[(i + 1) * 2])
  const manual = operation('drive')
  manual.doors()
  manual.advance(2)
  manual.notch(4)
  manual.updateTraffic([later], 1003)
  assert.equal(manual.power, 4)
  assert.equal(manual.d, original)
  assert.ok(!manual.following)
  manual.advance(1)
  assert.ok(manual.speed > 0)
})

test('Live pacing falls back cleanly across a stale feed, route change, reset and time acceleration', () => {
  const sim = operation(),
    train = service()
  assert.ok(sim.following)
  sim.updateTraffic([], 1001)
  assert.ok(!sim.following)
  sim.updateTraffic([train], 1001)
  assert.ok(sim.following)
  sim.updateTraffic([{ ...train, p: { ...p, stops: p.stops.filter((id) => id !== '723') } }], 1002)
  assert.ok(!sim.following)
  sim.updateTraffic([train], 1003)
  sim.rate = 2
  assert.ok(!sim.following)
  sim.rate = 1
  sim.updateTraffic([train], 1200)
  assert.ok(!sim.following)
  sim.reset(i)
  sim.updateTraffic([train], 1000)
  assert.ok(!sim.following)
})

test('Live pacing stays within train capability and responds to a later arrival', () => {
  assert.equal(approachSpeed(1500, 13, 11, 17), 17)
  assert.ok(approachSpeed(1500, 13, 147, 18) < approachSpeed(1500, 13, 104, 18))
  for (let secs = 1; secs < 300; secs += 7)
    for (let speed = 0; speed < 26; speed += 3) {
      const v = approachSpeed(770, speed, secs, 19)
      assert.ok(v >= 0 && v <= 19)
    }
})
test('Both traffic panels select the next boarding opportunity and exclude terminating trains', () => {
  const first = service(1000),
    other = service(1020)
  const list = arrivalsAt([other, first], '723', 995)
  assert.equal(list[0][0], first)
  assert.equal(list[1][0], other)
  assert.equal(arrivalsAt([other, first], p.stops.at(-1), 998).length, 0)
})
test('Onboard map tracks the player and uses the live clock for other trains', () => {
  const sim = operation()
  const m = Object.create(MetroMap.prototype)
  m.opts = { train: sim.train, simulation: sim }
  sim.d += 49
  const [x, y, a] = m.position(sim.train, 1020)
  assert.deepEqual([x, y, a], point(p, sim.d))
  const other = service(1040)
  assert.deepEqual(m.position(other, 1070), point(p, stateAt(other, 1070).d))
  m.view = { k: 0.22 }
  m.w = 312
  m.h = 188
  m.focus(x, y, m.view.k)
  assert.equal(m.view.k, 0.22)
  assert.deepEqual(m.pos(x, y), [156, 94])
})
