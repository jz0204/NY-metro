import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { illumination, sunPosition } from '../src/sky.js'
import { foliage } from '../src/scene/streets.js'

test('New York solar time tracks the solstices independently of browser time zone', () => {
  const get = (s) => sunPosition(Date.parse(s) / 1000)
  const summer = get('2026-06-21T16:58:00Z')
  const winter = get('2026-12-21T16:54:00Z')
  assert.ok(Math.abs(summer[0]) < 0.025 && summer[1] > 0.95 && summer[2] > 0)
  assert.ok(Math.abs(winter[0]) < 0.025 && winter[1] > 0.41 && winter[1] < 0.46 && winter[2] > 0)
  assert.ok(get('2026-03-20T12:58:00Z')[0] > 0.85)
  assert.ok(get('2026-03-20T21:15:00Z')[0] < -0.84)
  assert.ok(get('2026-12-21T04:57:00Z')[1] < -0.94)
})

test('Lighting modes control the sky, direct sun and window lights without changing the date', () => {
  for (const mode of ['gold', 'night', 'local', 'day', 'dawn']) {
    const sky = illumination(mode, Date.parse('2026-03-08T07:05:00Z') / 1000)
    assert.ok(Math.abs(Math.hypot(...sky.axis) - 1) < 0.000001)
    for (const k of ['day', 'twilight', 'sun', 'lights']) assert.ok(sky[k] >= 0 && sky[k] <= 1)
    if (mode === 'local' || mode === 'night') assert.ok(sky.lights === 1 && sky.sun === 0 && sky.day === 0)
    if (mode === 'gold') assert.ok(sky.twilight > 0.96 && sky.axis[0] < -0.9)
    if (mode === 'day') assert.ok(sky.day === 1 && sky.sun === 1 && sky.lights === 0)
  }
})

test('Outdoor street tiles contain road and surface rail geometry and quantized tree records', () => {
  const { streets } = JSON.parse(gunzipSync(readFileSync('public/corridors.gz')))
  const counts = [0, 0, 0, 0]
  for (const tile of Object.values(streets.tiles)) {
    tile.forEach((list, i) => (counts[i] += list.length))
    for (const r of tile[0]) {
      assert.equal(r.length, 8)
      assert.ok(r[4] >= 24 && Math.abs(r[5]) >= 1 && r[7] >= 0 && r[7] <= 3)
      assert.ok(typeof streets.names[r[6]] === 'string')
      assert.ok((r[0] !== r[2] || r[1] !== r[3]) && r.every(Number.isFinite))
    }
    for (const t of tile[1]) assert.ok(t.length === 3 && t[2] > 0 && t[2] <= 46)
  }
  assert.deepEqual(counts, [17316, 31358, 2925, 1091])
  const crown = foliage(96)
  assert.ok(crown.attributes.position.array.every(Number.isFinite))
  assert.ok(crown.attributes.uv.array.every((v) => v >= 0 && v <= 1))
})
