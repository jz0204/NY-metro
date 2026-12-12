import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { prepare, point, order, demoTrain } from '../src/network.js'
import { connectInfrastructure, assignCars } from '../src/infrastructure.js'
import { trackReference } from '../src/railway.js'
import { Operation, vehicleSpec } from '../src/operation.js'
import { connections, stationDisplay } from '../src/connections.js'

const read = (f) => JSON.parse(gunzipSync(readFileSync('public/' + f + '.gz')))
const survey = read('survey')
const data = prepare({ ...read('network'), survey }, read('railway'))
connectInfrastructure(data)
const p = data.byLine['7'].find((p) => p.direction === 'N' && p.stops.includes('723'))
const now = 123456
const run = (line, direction, stop, time, id) => {
  const r = data.byLine[line].find(
    (r) => r.direction === direction && r.stops.includes(stop) && r.stops.at(-1) !== stop,
  )
  return { ...demoTrain(r, r.stops.indexOf(stop), time), id, live: true, demo: false }
}

test('Directional alignments retain all stops and strictly increasing distance after survey corrections', () => {
  const ids = new Set(survey.tracks.map((t) => t[0]))
  assert.equal(ids.size, 1857)
  assert.equal(survey.platforms.length, 925)
  for (const route of data.patterns) {
    assert.equal(route.stops.length, route.dist.length)
    for (let i = 1; i < route.meters.length; i++)
      assert.ok(route.meters[i] > route.meters[i - 1], route.shape)
    route.dist.forEach((at, i) => {
      const [, x, y] = data.stops[route.stops[i]]
      const [px, py] = point(route, at)
      assert.ok(Math.hypot(px - x, py - y) * 1.81 < 120)
      if (i) assert.ok(at > route.dist[i - 1] + 250)
    })
    const refs = route.rail.references
    assert.equal(
      refs.some((r) => r[1]),
      route.line !== 'SI',
    )
    refs.forEach(([at, name], i) => {
      assert.ok(!name || ids.has(name))
      if (i) assert.ok(at >= refs[i - 1][0])
    })
  }
  assert.match(trackReference(p, 0), /^IRT-/)
  assert.equal(trackReference(data.byLine.SI[0], 0), null)
})
test('Every active stop links to a station complex and at least one mapped entrance', () => {
  assert.equal(survey.entrances.length, 2120)
  assert.equal(Object.keys(survey.complexes).length, 445)
  for (const id of Object.keys(data.stops)) {
    assert.ok(survey.transferStops[id].includes(id))
    assert.ok(survey.byStation[id].length)
    for (const exit of survey.byStation[id]) {
      assert.ok(exit[3].includes(id))
      assert.ok(exit[4] >= 0 && exit[4] <= 3)
    }
  }
  assert.deepEqual(new Set(survey.transferStops['723']), new Set(['723', '631', '901']))
  assert.ok(!survey.transferStops['723'].includes('725'))
})
test('Fleet numbers are repeatable, distinct and from the active stock of the right class', () => {
  for (const line of order) {
    const spec = vehicleSpec(line)
    for (const r of data.byLine[line]) {
      const trip = demoTrain(r, 0, now)
      const cars = assignCars(survey.inventory, trip, spec)
      assert.equal(cars.length, spec.cars)
      assert.equal(new Set(cars).size, cars.length)
      assert.deepEqual(assignCars(survey.inventory, { ...trip }, spec), cars)
      const active = survey.inventory[spec.model]?.map((n) => n >> 1)
      if (line === 'SI') assert.ok(cars.every((n) => n >= 100 && n < 175))
      else
        assert.ok(
          cars.every((n) => active.includes(n)),
          spec.model,
        )
    }
  }
})
test('Grand Central transfers group by service, direction and station code and skip terminating runs', () => {
  const train = run('7', 'N', '723', now, 'own')
  const opposite = run('7', 'S', '723', now + 35, 'opposite')
  const local = run('6', 'S', '631', now + 68, 'best')
  const later = run('6', 'S', '631', now + 82, 'later')
  const choices = connections(data, [later, train, local, opposite], '723', now, train)
  assert.equal(choices[0].train.id, 'opposite')
  assert.equal(choices[1].train.id, 'best')
  assert.equal(choices[1].stop, '631')
  assert.ok(choices.some((row) => row.train.demo && row.train.p.line === 'GS' && row.stop === '901'))
  assert.ok(!choices.some((row) => ['own', 'later'].includes(row.train.id)))
  for (const { train, stop } of choices) assert.notEqual(train.p.stops.at(-1), stop)
})
test('A departure board separates the held run, live estimates, opposite platform and expired feed', () => {
  const own = run('7', 'N', '723', now, 'own')
  const opposite = run('7', 'S', '723', now + 20, 'opposite')
  const later = run('7', 'N', '723', now + 98, 'later')
  const service = new Operation({ train: own, mode: 'ride', at: now, explore: own.p.stops.indexOf('723') })
  service.updateTraffic([own, opposite, later], now)
  assert.deepEqual(stationDisplay(service, '723', now), [
    ['7', own.p.dest, 'Boarding', 'Simulation'],
    ['7', later.p.dest, '2 min', 'Live'],
  ])
  assert.equal(stationDisplay(service, '723', now + 50)[1][2], '< 1 min')
  assert.equal(stationDisplay(service, '723', now + 71).length, 1)
  service.clock += 56
  service.updateTraffic([own, opposite, later], now)
  assert.equal(service.report, null)
})
