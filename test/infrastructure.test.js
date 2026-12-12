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

import { carFrame, riderFrame, halfJoin, maxCars, positionCars, poses } from '../src/scene/articulation.js'

test('A G rider crosses each joint continuously through curves and matches the rigid coaches at both ends', () => {
  const spec = vehicleSpec('G')
  const samples = poses()
  const p = data.byLine.G.find((p) => p.direction === 'N')
  for (const distance of [0, 4910, 9813, 13482, ...p.dist]) {
    positionCars(samples, p, spec, distance)
    for (let j = 1; j < spec.cars; j++) {
      const mid = spec.length * j
      const a = riderFrame(samples, spec, mid - 0.0001)
      const b = riderFrame(samples, spec, mid + 0.0001)
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.001)
      assert.ok(Math.hypot(a[2] - b[2], a[3] - b[3]) < 0.001)
      for (let i = -12; i <= 12; i++) {
        const z = mid + (halfJoin * i) / 12
        const [x, y, u, v] = riderFrame(samples, spec, z)
        assert.ok(Math.abs(Math.hypot(u, v) - 1) < 1e-6)
        if (Math.abs(i) === 12) {
          const end = carFrame(samples, spec, z)
          assert.ok(Math.hypot(x - end[0], y - end[1]) < 0.0001)
        }
      }
    }
  }
})

test('Each car rotates around its own bogies without stretching its passenger compartment', () => {
  const buf = poses()
  const spec = vehicleSpec('7')
  const centre = p.dist[p.stops.indexOf('723')] + 1890
  positionCars(buf, p, spec, centre)
  const forward = buf.slice(0, 4 * maxCars)
  positionCars(buf, p, spec, centre, true)
  assert.deepEqual(buf.slice(0, 4 * maxCars), forward)
  for (let i = 0; i < spec.cars; i++) {
    const near = carFrame(buf, spec, i * spec.length + 0.12)
    const far = carFrame(buf, spec, (i + 1) * spec.length - 0.12)
    const other = carFrame(buf, spec, (spec.cars - i) * spec.length - 0.12, [], true)
    assert.ok(Math.abs(Math.hypot(near[2], near[3]) - 1) < 1e-6)
    assert.ok(Math.abs(Math.hypot(near[0] - far[0], near[1] - far[1]) - spec.length + 0.24) < 1e-5)
    assert.equal(near[2], far[2])
    assert.equal(near[3], far[3])
    assert.ok(Math.hypot(near[0] - other[0], near[1] - other[1]) < 0.001)
  }
  assert.notEqual(forward[2], forward.at(-2))
})

test('Car centres follow the directional alignment and reverse consists meet at the right end', () => {
  for (const line of order) {
    const spec = vehicleSpec(line)
    assert.ok(spec.cars <= maxCars)
    const track = data.byLine[line][0],
      buf = poses()
    for (const dist of [0, 0.432 * track.dist.at(-1), track.dist.at(-1)]) {
      positionCars(buf, track, spec, dist)
      positionCars(buf, track, spec, dist + spec.total, true)
      const nose = carFrame(buf, spec, 0.07)
      const opposite = carFrame(buf, spec, 0.07, [], true)
      for (const v of buf) assert.ok(Number.isFinite(v))
      // Bogies on either side of a bend can point slightly different ways.
      const [x, y] = point(track, dist + spec.total / 2)
      for (const [a, b] of [nose, opposite]) {
        assert.ok(Math.hypot(x * 1.81 - a, y * 1.81 - b) < 2.87, line)
      }
    }
  }
})

test('Paired units end in cab cars and match the car grouping for each service', () => {
  const leads = (spec) => new Set(survey.inventory[spec.model].filter((n) => n & 1).map((n) => n >> 1))
  for (const line of order.filter((l) => !['SI', 'GS', 'FS'].includes(l))) {
    const spec = vehicleSpec(line)
    const cabs = leads(spec)
    const length = spec.cars % 5 === 0 ? 5 : 4
    for (const route of data.byLine[line]) {
      const cars = assignCars(survey.inventory, demoTrain(route), spec)
      assert.ok(cabs.has(cars[0]) && cabs.has(cars.at(-1)), line + ' end cars ' + cars)
      if (spec.model === 'R188') {
        const join = route.direction === 'S' ? 6 : 5
        assert.ok(cabs.has(cars[join - 1]) && cabs.has(cars[join]))
      } else if (cars.length === length * 2) {
        assert.ok(cabs.has(cars[length - 1]) && cabs.has(cars[length]), line + ' inner cabs ' + cars)
      }
    }
  }
})

test('Street labels and station metadata remain tied to their station complex', () => {
  assert.ok(survey.entrances.filter((e) => e[5]).length >= 2100)
  assert.ok(survey.byStation['723'].some((e) => e[5].includes('E 42 St') && e[5].includes('Lexington Av')))
  assert.deepEqual(survey.stations['723'], [1915, '-4'])
  assert.equal(survey.levels['903249947'], '-4')
  assert.ok(Object.keys(survey.stairs).length >= 70)
})

test('Hall entrances line up with ceiling openings, fit each platform and lead to an exit', async () => {
  const { platformAt } = await import('../src/railway.js')
  const { concourse } = await import('../src/walk.js')
  let matched = 0,
    multiple = 0
  for (const r of data.patterns) {
    for (const [i, id] of r.stops.entries()) {
      const pl = platformAt(r, i, vehicleSpec(r.line))
      const halls = pl.halls
      assert.ok(halls.length > 0)
      if (halls.length > 1) multiple++
      for (const [j, h] of halls.entries()) {
        if (h.surveyed) matched++
        assert.ok(h.start > -pl.pad + 4 && h.back < pl.rear - 4)
        assert.ok(Math.abs((pl.marker - h.start - 2) / 4 - Math.round((pl.marker - h.start - 2) / 4)) < 1e-8)
        assert.ok(h.center - h.half > 1.32 && h.center + h.half < pl.width - 0.3)
        if (j > 0) assert.ok(h.start > halls[j - 1].back + 9)
        for (const z of [h.start - 1, h.end, h.back]) {
          assert.equal(concourse(pl, r.raised[i], z), h)
        }
        if (h.exit) assert.ok(h.exit[3].includes(id) && h.exit[4] & 2)
      }
    }
  }
  assert.ok(matched > 700 && multiple > 1000)
})

test('Parallel service platforms share a structure only when they run on the same level', () => {
  function cross(line, id, dir = 'N') {
    const route = data.byLine[line].find((p) => p.stops.includes(id) && p.direction === dir)
    return route.rail.crossSections[route.stops.indexOf(id)]
  }
  for (const [line, stop] of [
    ['D', 'D16'],
    ['A', 'A31'],
    ['1', '127'],
    ['4', '631'],
  ]) {
    const layout = cross(line, stop)
    assert.equal(layout.faces.length, 1)
    assert.ok(layout.faces[0].left && layout.faces[0].right)
    assert.equal(layout.tracks.length, 3)
    assert.ok(layout.matched[line + '/S'])
  }
  assert.equal(cross('7', '718').faces.length, 0)
  assert.equal(cross('7', '723').faces.length, 0)
  assert.equal(cross('7', '721').faces.length, 1)
  assert.equal(cross('7', '721').island, false)
})

test('All station cross sections preserve track clearances and keep neighboring platforms disjoint', () => {
  for (const p of data.patterns) {
    const spec = vehicleSpec(p.line)
    for (const [i, layout] of p.rail.crossSections.entries()) {
      const [side] = p.rail.platforms[i]
      const { far, outer, tracks, faces } = layout
      for (const f of faces) {
        assert.ok(f.hi > f.lo && f.lo >= far - 0.01 && f.hi <= outer + 0.01)
        for (const x of [0, ...tracks]) {
          const a = x * side
          assert.ok(
            a + spec.width / 2 < f.lo || a - spec.width / 2 > f.hi,
            p.line + ' ' + p.stops[i] + ' lane ' + x,
          )
        }
        for (const o of faces) if (o !== f) assert.ok(o.hi < f.lo || o.lo > f.hi)
      }
    }
  }
})

test('Both local platforms see the two Corona Yard leads between them at 111 St', () => {
  for (const dir of ['N', 'S']) {
    const p = data.byLine['7'].find((p) => p.direction === dir && p.stops.includes('705'))
    const layout = p.rail.crossSections[p.stops.indexOf('705')]
    assert.equal(layout.tracks.length, 3)
    assert.ok(layout.tracks[0] < -12 && layout.tracks[2] < -3.5)
    assert.equal(layout.faces.length, 1)
  }
})

test('Flushing-bound expresses pass local platforms on the shared deck, then fly over 111 St', async () => {
  const { trackSection } = await import('../src/railway.js')
  const express = data.byLine['7X'].find((r) => r.direction === 'N')
  const stations = data.passingStops(express)
  for (const id of ['711', '710', '709', '708', '706']) {
    const match = stations.find((t) => t.stop === id)
    assert.ok(match)
    assert.equal(trackSection(express, match.d).track, 'M')
    assert.ok(match.shift > 3.1 && match.shift < 5)
    assert.ok(match.platform.section.faces.some((f) => f.hi < -3))
  }
  assert.ok(!stations.some((t) => t.stop === '705'))
  // The two temporarily skipped local platforms are scenery even on
  // local runs. Their unserved faces must have no scheduled departures.
  const local = data.byLine['7'].find((r) => r.direction === 'N' && r.stops.includes('723'))
  for (const id of ['713', '711']) {
    assert.ok(!local.stops.includes(id))
    const face = data.passingStops(local).find((x) => x.stop === id)
    assert.ok(face && face.shift === 0)
    assert.equal(face.route.count, 0)
    assert.equal(data.patterns.includes(face.route), false)
  }
})

test('Station finishes separate vintage mosaic, IND, deep arched and modern station designs', async () => {
  const { stationStyle } = await import('../src/scene/architecture.js')
  assert.ok(stationStyle(data, '723').vault > 3)
  assert.ok(stationStyle(data, '726').contemporary)
  assert.ok(stationStyle(data, '127').ceramic)
  assert.equal(stationStyle(data, 'D16').rows, 3)
  assert.equal(stationStyle(data, 'A25').rows, 0)
  assert.notEqual(stationStyle(data, 'D16').main, stationStyle(data, 'A27').main)
})

test('Express runs see skipped stations only along the same level and clear of the track', async () => {
  const { passingAt } = await import('../src/passing.js')
  const { trackSection } = await import('../src/railway.js')
  let n = 0
  const seen = new Set()
  for (const p of data.patterns) {
    const stations = data.passingStops(p)
    assert.equal(stations, data.passingStops(p))
    const clearance = vehicleSpec(p.line).width * 0.5
    for (const record of stations) {
      const { d, route, stop, platform } = record
      seen.add(stop)
      n++
      assert.ok(!p.stops.includes(stop))
      const ref = route.dist[route.stops.indexOf(stop)]
      assert.equal(trackSection(p, d)?.level, trackSection(route, ref)?.level)
      assert.equal(passingAt(stations, d), record)
      for (const pos of p.dist) assert.equal(passingAt(stations, pos), undefined)
      for (const target of [0, ...platform.section.tracks]) {
        const offset = target * platform.side
        const gap = 0.15
        assert.ok(
          offset <= platform.edge - clearance + gap ||
            offset >= platform.edge + platform.width + clearance - gap,
          p.shape + ' ' + stop + ' ' + offset,
        )
        for (const f of platform.section.faces)
          assert.ok(
            offset <= f.lo - clearance + gap || offset >= f.hi + clearance - gap,
            p.shape + ' ' + stop + ' ' + offset + ' near ' + f.way,
          )
      }
    }
  }
  assert.ok(n > 1500 && seen.size > 135)
})

test('A northbound 2 passes the local platform at Columbus Circle without calling', () => {
  const t = run('2', 'N', '127', now, 'RED')
  const p = t.p
  const face = data.passingStops(p).find((t) => t.stop === '125')
  assert.ok(face)
  assert.equal(face.route.line, '1')
  assert.ok(face.shift > 3.01)
  const stops = p.stops.slice()
  const local = run('1', 'N', '125', now, 'LOCAL')
  const s = new Operation({ train: t, at: now, mode: 'ride' })
  s.departures = { wall: now, trains: [local, t] }
  const rows = stationDisplay(s, '125', now, face.route)
  assert.equal(rows[0][0], '1')
  assert.equal(rows[0][3], 'Live')
  assert.deepEqual(s.p.stops, stops)
  assert.ok(!s.p.stops.includes('125'))
})
