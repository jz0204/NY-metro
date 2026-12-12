import test from 'node:test'
import assert from 'node:assert/strict'
import {
  brakeReadout,
  doorReadout,
  fitControls,
  switchPoint,
  switchHit,
  flipSwitch,
  switches,
  switchHint,
  updatePanel,
  advanceWiper,
  wiperAngle,
  panelZ,
} from '../src/cab.js'

const setup = () => {
  const s = {
    mode: 'drive',
    camera: 'Cab',
    message(text) {
      this.msg = text
    },
  }
  fitControls(s)
  return s
}
test('Cab indicators follow actual door travel and applied braking effort', () => {
  const s = { speed: 0, applied: 0, open: true, door: 1 }
  assert.equal(doorReadout(s), 'DOORS OPEN')
  assert.ok(brakeReadout(s).cylinder > 0)
  s.open = false
  assert.equal(doorReadout(s), 'CLOSING')
  s.door = 0.001
  assert.equal(doorReadout(s), 'CLOSING')
  s.door = 0
  assert.equal(doorReadout(s), 'INTERLOCK')
  s.speed = 12
  assert.equal(brakeReadout(s).cylinder, 0)
  s.applied = -0.8
  const { pipe, cylinder } = brakeReadout(s)
  assert.ok(cylinder > 0 && pipe < 110)
  s.speed = 2
  assert.ok(brakeReadout(s).cylinder > cylinder)
  s.open = true
  assert.equal(doorReadout(s), 'OPENING')
})
test('Every switch has its own hit area, mechanical state, lamp and hover prompt', () => {
  const s = setup()
  const before = new Float32Array(8)
  const prev = updatePanel(s, before)
  const next = new Float32Array(8)
  for (const [k, [key, , label, initial]] of switches.entries()) {
    const hit = switchHit(switchPoint(k), panelZ)
    assert.equal(hit, key)
    assert.equal(s[key], initial)
    assert.ok(switchHint(s, key).includes(label.toLowerCase()))
    assert.ok(flipSwitch(s, hit))
    assert.equal(s[key], !initial)
    assert.equal(s.msg, label + (initial ? ' off' : ' on'))
    assert.equal(prev ^ updatePanel(s, next), 1 << k)
    assert.equal(next[k] + before[k], 1)
    assert.ok(flipSwitch(s, hit))
  }
  assert.equal(s.switchClick, 16)
  assert.equal(switchHit(0.818, 0.393), undefined)
  assert.equal(switchHit(0.63, 0.266), undefined)
  assert.equal(switchHit(0.933, 0.266), undefined)
  assert.equal(flipSwitch(s, 'horn'), false)
})
test('A passenger cannot reach a cab switch, even when facing an open door', () => {
  const s = setup()
  s.camera = 'Passenger'
  assert.equal(flipSwitch(s, 'assist'), false)
  s.camera = 'Cab'
  s.mode = 'ride'
  assert.equal(flipSwitch(s, 'assist'), false)
  s.mode = 'drive'
  s.paused = true
  assert.equal(flipSwitch(s, 'assist'), false)
  assert.equal(s.assist, true)
  assert.equal(s.switchClick, 0)
})
test('Blade sweep depends on elapsed time and finishes its stroke after the switch opens', () => {
  const s = setup(),
    fast = setup()
  flipSwitch(s, 'wipers')
  flipSwitch(fast, 'wipers')
  for (let i = 0; i < 84; i++) advanceWiper(s, 0.01)
  advanceWiper(fast, 2.52)
  assert.ok(Math.abs(s.wiperPhase - fast.wiperPhase) < 1e-6)
  assert.ok(wiperAngle(s.wiperPhase) > 0.85)
  flipSwitch(s, 'wipers')
  advanceWiper(s, 0.392)
  assert.ok(wiperAngle(s.wiperPhase) > 0.21)
  advanceWiper(s, 0.7)
  assert.equal(wiperAngle(s.wiperPhase), 0)
  assert.equal(s.wiperPhase, 0)
})
