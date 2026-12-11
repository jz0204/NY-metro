import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { prepare, match, demoTrain } from '../src/network.js'
import { speedCurve, trackSection } from '../src/railway.js'
import { Operation } from '../src/operation.js'
const get = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const network = prepare(get('network'), get('railway'))

test('Named structures and speed data cover both directions of the river crossing', () => {
  const touched = new Set()
  for (const p of network.patterns) {
    assert(p.rail.guide.length > 0)
    let last = -1
    for (const [at, feature] of p.rail.guide) {
      assert(at >= last)
      assert(feature.limit === null || (feature.limit > 0 && feature.limit <= 60))
      last = at
      if (feature.name === 'Steinway Tunnel') {
        touched.add(p.direction)
        assert.equal(feature.kind, 'tube')
        assert.equal(feature.limit, 55)
      }
    }
  }
  assert.deepEqual(touched, new Set(['N', 'S']))
})
test('Passenger driving anticipates the lower limit after Steinway and calls at Vernon', () => {
  const p = network.byLine['7'].find((p) => p.direction === 'N' && p.stops.includes('723'))
  const i = p.stops.indexOf('723')
  const s = new Operation({ train: demoTrain(p, i, 0), mode: 'ride', at: 0 })
  s.reset(i)
  const bore = p.rail.guide.find(([, f]) => f.name === 'Steinway Tunnel')
  assert.equal(trackSection(p, bore[0] + 100).track, '2')
  let ran = false
  for (let k = 0; k < 550; k++) {
    s.advance(0.4)
    if (s.section?.kind === 'tube') ran = true
    if (s.section?.limit === 35) assert.ok(s.speed < 16.22)
    if (s.i > i && s.open) break
  }
  assert(ran)
  assert.equal(s.p.stops[s.i], '721')
  assert(s.open && s.aligned)
})
test('Braking curve accounts for a lower limit ahead even if the current limit is unknown', () => {
  const p = {
    rail: {
      guide: [
        [0, { limit: null }],
        [200, { limit: 15 }],
      ],
    },
  }
  const target = 15 * 0.44704
  assert.equal(speedCurve(p, 0, 18), 18)
  assert(speedCurve(p, 110, 18) < 14)
  assert.equal(speedCurve(p, 200, 18), target)
})
for (const [id, line, stops] of [
  [
    '106400_D..S',
    'D',
    'A22 A24 D14 D15 D16 D17 D20 D21 D22 R31 R36 B12 B13 B14 B15 B16 B17 B18 B19 B20 B21 B22 B23 D43',
  ],
  [
    '106000_F..S55R',
    'F',
    'G32 G33 G34 G35 G36 A42 F20 F21 F22 F23 F24 F25 F26 F27 F29 F30 F31 F32 F33 F34 F35',
  ],
]) {
  test('Reported ' + line + ' diversion joins mapped tracks without scheduling unreported stops', () => {
    const calls = stops.split(' ')
    const train = match(
      network,
      { line, id, status: 1, stop: calls[0] + 'S', report: 1000 },
      { times: calls.map((station, i) => ({ arrival: 1000 + 120 * i, departure: 1019 + 120 * i, station })) },
      1000,
    )
    const { p, from } = train
    assert(p.diverted)
    assert.equal(p.line, line)
    assert.deepEqual(p.stops.slice(from), calls)
    assert.equal(p.rail.platforms.length, p.stops.length)
    assert(p.rail.guide.length)
    for (let i = 1; i < p.dist.length; i++) {
      assert(p.dist[i] > p.dist[i - 1])
      assert.equal(p.dist[i], p.meters[p.indices[i]])
    }
    const sim = new Operation({ train, mode: 'ride', at: 1000 })
    for (let j = 0; j < 500 && !sim.finished; j++) {
      sim.advance(0.5)
      if (sim.open && sim.i === from + 1) break
    }
    assert(sim.aligned && sim.open && sim.i === from + 1)
  })
}
