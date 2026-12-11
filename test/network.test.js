import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import {
  prepare,
  order,
  demoTrain,
  stock,
  traffic,
  schedules,
  stateAt,
  point,
  match,
  localTime,
} from '../src/network.js'
import { Operation } from '../src/operation.js'
const data = prepare(JSON.parse(gunzipSync(readFileSync('public/network.gz'))))
test('Every scheduled route and stop is on a traversable alignment', () => {
  assert.equal(order.length, 29)
  assert.deepEqual(order.toSorted(), Object.keys(data.routes).toSorted())
  assert.equal(Object.keys(data.stops).length, 496)
  assert.equal(Object.keys(data.serves).length, 496)
  for (const p of data.patterns) {
    assert.ok(stock(p.line))
    assert.equal(p.stops.length * 2, p.typical.length)
    p.dist.forEach((s, i) => {
      assert.ok(i === 0 || s > p.dist[i - 1])
      const [x, y] = point(p, s)
      const [name, xx, yy, structure] = data.stops[p.stops[i]]
      assert.ok(name && structure)
      assert.ok(Math.hypot(x - xx, y - yy) <= 5.01)
    })
  }
})
test('New York service day, overnight trips, stale reports', () => {
  const t = Date.parse('2026-12-12T05:10:00Z') / 1000
  assert.deepEqual(localTime(t), { day: 'Saturday', date: '20261212', second: 600 })
  const rows = schedules(data, t)
  assert.ok(rows.some((t) => t.times[0] < Date.parse('2026-12-12T05:00:00Z') / 1000))
  const fallback = traffic(data, { irt: { timestamp: t - 600 } }, t)
  assert.equal(fallback.trains.length, rows.length)
  assert.equal(fallback.fresh.length, 0)
})
test('Active vehicle forecasts resolve to matching directional patterns', () => {
  const v = { id: '000150_7..N', line: '7', stop: '723N', status: 2, sequence: 4, report: 998 }
  const u = {
    times: [
      { station: '723', arrival: 1030, departure: 1050 },
      { station: '721', arrival: 1300 },
      { station: '701', arrival: 3100 },
    ],
  }
  const train = match(data, v, u, 1000)
  const { d, i } = stateAt(train, 1000)
  assert.equal(train.p.stops.at(-1), '701')
  assert.equal(train.p.stops[i], '723')
  assert.ok(d > train.p.dist[i - 1] && d < train.p.dist[i])
  assert.ok(stateAt(train, 1038).stopped)
  assert.equal(match(data, { ...v, report: 2200 }, u, 1000), undefined)
  assert.equal(match(data, v, { ...u, cancelled: true }, 1000), undefined)
})
for (const l of order) {
  test('Passenger service opens at every stop and terminates on ' + l, () => {
    const p = data.byLine[l][0]
    const s = new Operation({ train: demoTrain(p, 0, 0), at: 0, mode: 'ride' })
    const seen = new Set()
    for (let j = 0; j < 15000 && !s.finished; j++) {
      s.advance(0.6)
      if (s.open) {
        seen.add(s.i)
        assert.ok(s.aligned)
      }
    }
    assert.equal(seen.size, p.stops.length)
    assert.ok(s.finished)
  })
}
test('Door interlock, driving, pause and assisted braking', () => {
  const p = data.byLine['7'][0],
    s = new Operation({ train: demoTrain(p, 0, 0), at: 0, mode: 'drive' })
  s.notch(5)
  s.advance(2)
  assert.equal(s.speed, 0)
  s.doors()
  s.advance(2.1)
  assert.equal(s.i, 1)
  s.notch(5)
  s.advance(12)
  assert.ok(s.speed > 10)
  s.doors()
  assert.ok(!s.open)
  s.paused = true
  const location = s.d
  s.advance(10)
  assert.equal(s.d, location)
  s.paused = false
  s.advance(220)
  assert.ok(s.aligned)
  s.doors()
  assert.ok(s.open)
})
test('An older vehicle stop report with downstream ETAs interpolates forward across polls', () => {
  const vehicle = { id: '000150_7..N', line: '7', stop: '723N', status: 1, sequence: 4, report: 900 }
  const u = {
    times: [
      { station: '721', arrival: 1200, departure: 1220 },
      { station: '701', arrival: 3200 },
    ],
  }
  const feed = {
    timestamp: 1000,
    vehicles: [vehicle, { ...vehicle, report: 898 }],
    updates: new Map([[vehicle.id, u]]),
  }
  const reports = traffic(data, { irt: feed }, 1000).trains.filter((t) => t.live)
  assert.equal(reports.length, 1)
  const t = reports[0]
  assert.equal(t.reported, 900)
  assert.ok(stateAt(t, 1000).d > t.p.dist[3])
  const next = match(data, vehicle, u, 1020)
  assert.ok(stateAt(next, 1020).d > stateAt(t, 1000).d)
})
test('Opposite-direction snapshot is projected at shared stations', () => {
  const p = data.byLine['7'].find((p) => p.direction === 'S')
  const q = data.byLine['7'].find((p) => p.direction === 'N')
  const t = demoTrain(p, p.stops.indexOf('723'), 0)
  const reverse = demoTrain(q, q.stops.indexOf('723'), 0)
  const s = new Operation({ train: t, at: 0, mode: 'drive', traffic: [reverse] })
  assert.ok(Math.abs(s.opposing - s.d) < 1)
})
