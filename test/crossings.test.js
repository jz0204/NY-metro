import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { prepare, point } from '../src/network.js'
import { bridgePlans, cableHeight, flyover } from '../src/crossings.js'
import { buildingsInSight } from '../src/scene/horizon.js'
import { bridgeDeck, bridgeGround, expressDeck } from '../src/scene/bridges.js'

const read = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const corridors = read('corridors')
const data = prepare(read('network'), read('railway'))
const seen = new Set()
const cases = []
for (const p of data.patterns)
  for (const bridge of bridgePlans(p, corridors.piers)) {
    const key = p.line + p.direction + '/' + bridge.type
    if (seen.has(key)) continue
    cases.push([p, bridge])
    seen.add(key)
  }

test('Named crossings align with the piers on both sides of the East River', () => {
  const kinds = new Set()
  for (const [p, bridge] of cases) {
    const { type, suspension, from, to, a, b, centre, height } = bridge
    kinds.add(type)
    assert.ok(from < to && Number.isFinite(centre))
    if (!suspension) continue
    assert.ok(a > from && b < to)
    const span = type === 'manhattan' ? 446 : 488
    assert.ok(Math.abs(b - a - span) < 4)
    const middle = (a + b) * 0.5
    assert.ok(cableHeight(bridge, middle) < height * 0.27)
    for (const marker of [a, b]) {
      assert.ok(Math.abs(cableHeight(bridge, marker) - height) < 1e-7)
      const [x, y] = point(p, marker)
      assert.ok(corridors.piers[bridge.name].some(([u, v]) => Math.hypot(x - u, y - v) * 1.81 < 12))
    }
    if (type === 'manhattan') assert.ok(Math.abs(centre) > 4.4)
  }
  assert.deepEqual([...kinds].sort(), ['arch', 'lift', 'manhattan', 'swing', 'williamsburg'])
  for (const key of [
    'BS/manhattan',
    'NN/manhattan',
    'DN/manhattan',
    'QS/manhattan',
    'MN/williamsburg',
    'JS/williamsburg',
    'ZN/williamsburg',
  ])
    assert.ok(seen.has(key))
})

test('All bridge draws use finite geometry with positive dimensions', () => {
  for (const [p, plan] of cases) {
    let count = 0
    const check = (...args) => {
      assert.ok(args.every(Number.isFinite))
      assert.ok(args.slice(3).every((k) => k > 0))
      count++
    }
    const view = { low: false, data: { corridors }, sim: { p } }
    const b = {
      view,
      box: (...args) => check(...args.slice(0, 6)),
      pole: (...args) => check(...args.slice(0, 5)),
      add: (shape, ...args) => check(...args.slice(0, 6)),
    }
    for (let u = plan.from; u <= plan.to; u += 4) {
      bridgeDeck(b, {}, u, true)
      assert.ok(Number.isFinite(bridgeGround(view, u, -8)))
    }
    assert.ok(count > 280)
  }
})

test('Flushing express viaduct crosses above both 111 St local platforms', () => {
  for (const p of data.byLine['7'].filter((p) => p.stops.includes('705'))) {
    const d = flyover(p)
    assert.ok(Math.abs(d - p.dist[p.stops.indexOf('705')]) < 8)
    const view = { data: { corridors }, sim: { p } },
      boxes = []
    const b = { view, box: (...args) => boxes.push(args) }
    expressDeck(b, d, { facility: { track: '2' } })
    assert.ok(boxes.some(([x, y]) => x < -5 && y > 5.72))
    assert.equal(flyover(data.byLine.A[0]), null)
  }
})

test('Window views across the water use distant footprints above the moving water layer', () => {
  const { towers, water } = corridors
  assert.ok(towers.length > 9600)
  assert.ok(
    towers.every(
      ([x, z, w, l, r, h, min, k]) =>
        Number.isFinite(x + z + r) && w > 0 && l > 0 && h > min && k >= 0 && k < 6,
    ),
  )
  const blocks = buildingsInSight(towers, 626 * 1.81, 4526 * 1.81, false)
  assert.ok(
    blocks.some(([x, z, , , , height]) => Math.abs(x + 783) < 22 && Math.abs(z - 7520) < 22 && height > 405),
  )
  assert.ok(water['1,8']?.length)
  assert.ok(water['2,8']?.length)
  assert.ok(blocks.length > buildingsInSight(towers, 626 * 1.81, 4526 * 1.81, true).length)
})

test('Scenic starts board a scheduled route at the advertised window, platform or cab', async () => {
  const { journeys, startJourney } = await import('../src/journeys.js')
  const { Operation } = await import('../src/operation.js')
  const now = 1797040296
  for (const item of journeys) {
    const train = startJourney({ ...data, corridors }, item, now)
    assert.ok(train.demo && !train.live)
    assert.equal(train.p.line, item.line)
    assert.equal(train.p.direction, item.direction)
    const sim = new Operation({
      train,
      at: now,
      sky: item.sky,
      mode: item.mode === 'drive' ? 'drive' : 'ride',
      explore: item.mode === 'walk' ? train.p.stops.indexOf(item.stop) : null,
      windowSeat: item.side,
    })
    assert.equal(sim.walker.outside, item.mode === 'walk')
    if (item.stop) assert.equal(sim.p.stops[sim.i], item.stop)
    if (item.bridge) {
      const span = bridgePlans(sim.p, corridors.piers).find((x) => x.type === item.bridge)
      assert.ok(Math.abs(sim.d - span.from - item.metres) < 0.01)
      assert.ok(sim.speed > 1 && !sim.open)
    }
    if (item.side) assert.ok(sim.walker.sitting && Math.sign(sim.walker.x) === item.side)
    if (item.mode === 'drive') assert.equal(sim.camera, 'Cab')
    if (item.id === 'gangway') {
      assert.equal(sim.spec.model, 'R211T')
      assert.equal(sim.walker.car, 0)
      sim.walker.keys.add('KeyW')
      for (let j = 0; j < 26; j++) sim.advance(0.1)
      sim.walker.stop()
      assert.equal(sim.walker.car, 1)
    }
    for (let i = 0; i < 12; i++) sim.advance(0.16)
    assert.ok(Number.isFinite(sim.d + sim.speed + sim.walker.eyeHeight))
  }
})
