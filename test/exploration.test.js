import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { prepare, demoTrain, point, order } from '../src/network.js'
import { Operation, vehicleSpec } from '../src/operation.js'
import { platformAt, corridorAt } from '../src/railway.js'
import { doorPositions } from '../src/walk.js'
const unpack = (name) => JSON.parse(gunzipSync(readFileSync('public/' + name + '.gz')))
const data = prepare(unpack('network'), unpack('railway'))
function trainAt(id, line = '7', mode = 'ride') {
  const p =
    data.byLine[line].find((p) => p.direction === 'N' && p.stops.includes(id)) ??
    data.byLine[line].find((p) => p.stops.includes(id))
  const i = p.stops.indexOf(id)
  const sim = new Operation({ train: demoTrain(p, i, 0), mode, at: 0 })
  sim.reset(i)
  return sim
}
function move(w, code, duration) {
  w.keys.add(code)
  for (let j = 0; j < Math.ceil(duration * 60); j++) w.update(1 / 60)
  w.stop()
}
test('Every scheduled segment maps to a directional railway with a valid station layout', () => {
  const mapped = new Set()
  for (const p of data.patterns) {
    const spec = vehicleSpec(p.line)
    assert.equal(p.rail.platforms.length, p.stops.length)
    for (let i = 0; i < p.stops.length; i++) {
      const id = p.stops[i]
      const pl = platformAt(p, i, spec)
      assert.ok(pl.side === 1 || pl.side === -1)
      assert.ok(pl.width >= 3.8 && pl.width <= 10.5)
      const [x, y] = point(p, p.dist[i])
      assert.ok(corridorAt(p, p.dist[i]))
      const [, a, b] = data.stops[id]
      assert.ok(Math.hypot(x - a, y - b) * 1.81 < 120, p.shape + '/' + id)
      if (i) {
        assert.ok(p.dist[i] - p.dist[i - 1] > 250)
        mapped.add([p.line, p.stops[i - 1], id].join('/'))
      }
    }
  }
  assert.equal(mapped.size, 2076)
})
test('The 7 uses the island at Grand Central and side platform at Vernon Blvd', () => {
  const s = trainAt('723')
  assert.equal(s.walker.platform.side, -1)
  assert.ok(s.walker.platform.island)
  s.reset(s.p.stops.indexOf('721'))
  assert.equal(s.walker.platform.side, 1)
  assert.equal(s.walker.platform.island, false)
})
test('Walk behind the safety strip, board every car and leave in either direction', () => {
  for (const id of ['723', '721', '716']) {
    const t = trainAt(id)
    const w = t.walker,
      side = w.platform.side
    assert.ok(w.placeOutside(true))
    t.advance(14)
    assert.ok(t.open && t.aligned)
    for (let c = 0; c < t.spec.cars; c++) {
      for (const door of doorPositions(t.spec)) {
        w.z = door + c * t.spec.length
        w.x = side * (w.platform.edge + 0.65)
        w.face((-side * Math.PI) / 2)
        move(w, 'KeyW', 0.83)
        assert.equal(w.area, 'car')
        assert.equal(w.car, c)
        move(w, 'KeyS', 0.83)
        assert.equal(w.area, 'platform')
      }
    }
    assert.ok(w.board())
    t.advance(12)
    assert.ok(!t.open)
    assert.ok(t.speed > 0)
  }
})
test('A walking passenger cannot clip through a car wall or a closed door', () => {
  const t = trainAt('723', '7', 'drive')
  const w = t.walker
  t.camera = 'Passenger'
  t.doors()
  t.advance(4)
  w.face(-Math.PI / 2)
  w.z = 2.32
  move(w, 'KeyW', 1.6)
  assert.equal(w.area, 'car')
  assert.ok(w.x > -0.99)
  assert.equal(w.placeOutside(), false)
  w.placeInside()
  w.z = 4.41
  w.face(Math.PI / 2)
  move(w, 'KeyW', 2)
  assert.ok(w.x < 0.58)
})
test('Walk the full length of an open-gangway G in both directions while in motion', () => {
  const sim = trainAt('G33', 'G')
  const w = sim.walker
  assert.equal(sim.spec.model, 'R211T')
  sim.open = false
  sim.door = 0
  sim.speed = 11
  sim.served = false
  sim.i++
  w.x = 0.314
  w.face(Math.PI)
  const cars = new Set()
  w.keys.add('KeyW')
  for (let i = 0; i < 420; i++) {
    sim.advance(0.1)
    cars.add(w.car)
    assert.equal(w.area, 'car')
  }
  w.stop()
  assert.deepEqual([...cars], [0, 1, 2, 3, 4])
  assert.ok(w.z < sim.spec.total - 0.55 && w.z > sim.spec.total - 0.61)
  w.face(0)
  move(w, 'KeyW', 46)
  assert.equal(w.car, 0)
  assert.ok(w.z >= 1.92 && w.z < 1.96)
  const closed = trainAt('723')
  closed.walker.face(Math.PI)
  move(closed.walker, 'KeyW', 6)
  assert.equal(closed.walker.car, 0)
})
test('The side of a gangway and the last bench are separate collision zones', () => {
  const s = trainAt('G33', 'G')
  const w = s.walker
  w.z = s.spec.length - 0.34
  w.face(0)
  move(w, 'KeyD', 1.4)
  assert.ok(w.x < 0.55)
  assert.ok(w.places.every((p) => p.z < s.spec.length - 0.61))
})
test('Walk the stairs to both an elevated and underground mezzanine and back', () => {
  for (const id of ['723', '721', '716', '712']) {
    const t = trainAt(id),
      w = t.walker
    assert.ok(w.placeOutside(true))
    const { side, edge } = w.platform
    const hall = w.hall
    w.x = side * (edge + hall.center)
    w.z = hall.start - 1
    const start = w.eyeHeight
    w.face(Math.PI)
    move(w, 'KeyW', 13)
    assert.equal(w.area, 'stairs')
    assert.ok(w.atExit)
    assert.ok(Math.abs(w.eyeHeight - start - hall.height) < 0.05)
    move(w, 'KeyS', 11)
    assert.equal(w.area, 'platform')
  }
})
test('No automatic or manual departure when the player is on a platform', () => {
  const t = trainAt('721', '7', 'drive')
  assert.ok(t.walker.placeOutside(true))
  t.doors()
  t.notch(5)
  t.advance(17)
  assert.equal(t.speed, 0)
  assert.equal(t.door, 1)
  t.walker.board()
  t.doors()
  t.advance(3)
  t.notch(4)
  t.advance(5)
  assert.ok(t.speed > 3)
})
test('Aisle movement, seating and boarding work on all service types', () => {
  for (const l of order) {
    const t = trainAt(data.byLine[l][0].stops[0], l)
    const w = t.walker,
      z = w.z
    w.face(0)
    move(w, 'KeyW', 2)
    assert.ok(z - w.z > 3)
    w.seat()
    assert.ok(w.sitting && w.eyeHeight < 2.45)
    move(w, 'KeyS', 0.2)
    assert.ok(!w.sitting && w.eyeHeight > 2.6)
    assert.ok(w.placeOutside())
    assert.equal(t.camera, 'Passenger')
    t.switchMode()
    assert.equal(t.camera, 'Cab')
    assert.equal(t.mode, 'drive')
    assert.equal(w.area, 'car')
  }
})
test('Every stop and every destination has a decodable clip address', () => {
  const clips = readFileSync('public/announcements.bin')
  const len = clips.readUInt32LE(0),
    idx = JSON.parse(clips.toString('utf8', 4, 4 + len))
  for (const key of [
    'stand',
    'last',
    'next',
    'here',
    ...Object.keys(data.stops),
    ...data.patterns.map((p) => p.line + '-' + p.stops.at(-1)),
  ]) {
    const [start, size] = idx[key]
    assert.ok(size > 900 && start + size <= clips.length - 4 - len)
    assert.equal(clips.toString('ascii', 4 + len + start, 4 + len + start + 3), 'ID3')
  }
})

test('Long-car transverse seats are usable in both directions with an unobstructed aisle', () => {
  for (const line of ['B', 'D', 'N', 'Q', 'W', 'FS']) {
    const t = trainAt(data.byLine[line][0].stops[0], line)
    t.camera = 'Passenger'
    const w = t.walker
    const pairs = w.places.filter((p) => p.paired)
    assert.equal(pairs.length, 24)
    for (const place of pairs) {
      w.seat(place)
      assert.ok(w.sitting)
      assert.equal(w.z, place.z)
      assert.equal(w.x, place.x)
      assert.ok(Math.abs(Math.cos(w.yaw)) > 0.95)
      assert.ok(!w.blocksDoors)
      w.seat()
      assert.ok(!w.sitting)
      assert.ok(Math.abs(w.x) < 0.33)
    }
    w.placeInside()
    w.face(0, 0)
    move(w, 'KeyW', 12)
    assert.ok(w.z < 2.05, line + ' aisle ' + w.z)
    w.face(Math.PI, 0)
    move(w, 'KeyW', 12)
    assert.ok(w.z > t.spec.length - 0.75, line + ' return aisle')
  }
})
test('The picked seat and sitting camera use the same car, row and side', () => {
  const t = trainAt('723')
  t.camera = 'Passenger'
  const w = t.walker
  assert.ok(!w.places.some((p) => p.paired))
  w.placeInside(6)
  for (const place of w.places) {
    const z = 6 * t.spec.length + place.z
    const [target, range] = w.placeNear(place.x, z)
    assert.ok(range < 0.01)
    w.seat(target)
    assert.equal(w.car, 6)
    assert.equal(w.z, z)
    assert.equal(w.x, place.x)
    w.seat()
  }
})

test('Choose glass on either side without leaving the selected carriage, then stand up', () => {
  for (const line of order) {
    const p = data.byLine[line][0]
    const sim = new Operation({ train: demoTrain(p, 0, 0), mode: 'ride', at: 0 })
    const w = sim.walker,
      car = sim.spec.cars - 1
    w.placeInside(car)
    for (const side of [-1, 1]) {
      assert.ok(w.windowSeat(side))
      assert.equal(w.car, car)
      assert.equal(Math.sign(w.x), side)
      assert.ok(w.sitting && w.yaw === side * Math.PI * 0.5)
      assert.ok(Math.abs(w.z - w.nearestDoor) > 1.07)
      assert.ok(w.eyeHeight > 2.22 && w.eyeHeight < 2.53)
    }
    move(w, 'KeyW', 0.25)
    assert.ok(!w.sitting && w.eyeHeight > 2.72)
  }
})

test('Crouching smoothly lowers the eyes and reduces walking speed without crossing the platform edge', () => {
  const sim = trainAt('721')
  const w = sim.walker
  w.placeOutside(true)
  const y = w.eyeHeight
  w.crouch = true
  w.update(0.12)
  assert.ok(w.eyeHeight < y && w.eyeHeight > y - 0.3)
  w.update(0.5)
  assert.ok(Math.abs(w.eyeHeight - y + 0.505) < 0.002)
  w.face((-w.platform.side * Math.PI) / 2)
  move(w, 'KeyW', 2)
  assert.ok(w.outside && Math.abs(w.x) > w.platform.edge + 0.2)
  assert.ok(!w.windowSeat(1))
  w.crouch = false
  w.update(0.51)
  assert.ok(w.eyeHeight > y - 0.03)
})

test('Watch trains arrive and leave from a bench, then stand up and walk', () => {
  for (const id of ['723', '721', '712']) {
    const s = trainAt(id),
      w = s.walker
    w.placeOutside(true)
    const { side, edge } = w.platform
    w.x = side * (edge + 1.42)
    for (w.z = 1; w.z < 126; w.z += 0.12) if (w.besideBench) break
    assert.ok(w.besideBench, id)
    const h = w.eyeHeight
    assert.ok(w.seat())
    assert.ok(w.sitting && w.outside && w.eyeHeight < h)
    const z = w.localZ
    const x = w.x
    assert.ok(s.letGo())
    for (let j = 0; j < 800; j++) {
      s.advance(0.1)
      assert.ok(w.sitting && Math.abs(w.localZ - z) < 0.001)
      assert.equal(w.x, x)
    }
    assert.equal(s.visit.kind, 'empty')
    assert.ok(s.lookForTrain(70))
    s.advance(20)
    assert.ok(Math.abs(w.localZ - z) < 0.001)
    s.skipWait()
    for (let j = 0; j < 600 && !w.canCross; j++) s.advance(0.1)
    assert.ok(w.canCross)
    assert.ok(w.sitting && Math.abs(w.localZ - z) < 0.001)
    w.face(0)
    move(w, 'KeyW', 1)
    assert.equal(w.area, 'platform')
    assert.ok(!w.sitting && w.x * side < edge + 1.65)
    assert.ok(w.localZ < z - 1.52)
  }
})

test('A platform bench has four targets and does not pull people out of stairwells', () => {
  const s = trainAt('723'),
    w = s.walker
  w.placeOutside(true)
  const { side, edge } = w.platform
  w.x = side * (edge + 1.209)
  for (w.z = 1; w.z < 116; w.z++) if (w.besideBench) break
  const [place] = w.benchNear()
  assert.ok(place)
  const z = s.d - place.bay * 4
  const seated = new Set()
  for (const off of [-0.87, -0.29, 0.29, 0.87]) {
    const [target, gap] = w.benchNear(side * (edge + 2.75), z + off)
    assert.ok(gap < 0.021)
    w.z = z + off
    assert.ok(w.seat(target))
    seated.add(w.z)
    assert.ok(w.seat())
  }
  assert.equal(seated.size, 4)
  w.area = 'stairs'
  assert.equal(w.seat(place), false)
  assert.ok(!w.sitting)
  w.area = 'platform'
  w.z = z + 7.01
  assert.equal(w.seat(place), false)
  assert.equal(w.seat(), false)
})
