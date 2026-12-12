import { clamp } from './network.js'

// On the platform the player's feet stay in station coordinates. The
// renderer positions the camera relative to the lead car, which may roll
// hundreds of metres while the player is walking to the stairs.
export function startApproach(s, seconds = 0) {
  if (!s.walker.outside || s.stationIndex === 0) return false
  const index = s.stationIndex
  const marker = s.p.dist[index]
  const runIn = Math.min(s.spec.total + 25, (marker - s.p.dist[index - 1]) * 0.73)
  const speed = Math.min(16, Math.sqrt(runIn * 1.73))
  const duration = runIn / speed + speed / 2.1
  const wait = Math.max(0, seconds - duration)
  const visit = { index, marker, kind: wait > 0 ? 'waiting' : 'arriving', speed, wait, duration }
  const z = s.walker.localZ
  s.visit = visit
  s.i = index
  s.d = marker - runIn
  s.walker.z = z - runIn
  s.mode = 'ride'
  s.camera = 'Passenger'
  s.served = s.open = s.finished = false
  s.power = s.accel = s.applied = s.door = s.alertTime = 0
  s.dwell = 9
  s.hold = s.playback = true
  s.clock = s.train.times[index * 2] - duration - wait
  s.speed = wait > 0 ? 0 : speed
  return true
}

export function startDeparture(s) {
  if (!s.walker.outside || !s.walker.canCross || s.last) return false
  const index = s.i,
    marker = s.p.dist[index]
  s.visit = {
    index,
    marker,
    kind: 'departing',
    end: Math.min(marker + s.spec.total + 94, s.p.dist[index + 1] - 20),
  }
  s.mode = 'ride'
  s.camera = 'Passenger'
  s.hold = false
  s.served = s.playback = true
  s.dwell = 2.85
  s.alertTime = 0
  return true
}
export function skipWait(s) {
  if (s.visit?.kind !== 'waiting') return
  s.clock += s.visit.wait
  s.visit.wait = 0
  s.visit.kind = 'arriving'
  s.speed = s.visit.speed
}
export function checkWait(s, dt) {
  const visit = s.visit
  if (!visit) return false
  if (visit.kind === 'waiting') {
    visit.wait = Math.max(0, visit.wait - dt)
    if (visit.wait === 0) skipWait(s)
    return true
  }
  return visit.kind === 'empty'
}
export function afterMovement(s, previous) {
  const visit = s.visit
  if (!visit) return
  s.walker.z += s.d - previous
  if (visit.kind === 'arriving' && s.aligned && s.door >= 0.999) {
    s.visit = null
    s.message('Train ready to board')
  } else if (visit.kind === 'departing' && s.d > visit.end) {
    visit.kind = 'empty'
    s.speed = s.accel = s.power = s.applied = 0
    s.message('Choose another departure')
  }
}

export function stationGain(s) {
  if (s.away) return 0
  const w = s.walker
  if (!w.outside) return 1
  const distance = Math.hypot(w.x, Math.max(0, -w.z, w.z - s.spec.total))
  const walls = w.area === 'stairs' ? clamp(1.25 - (w.localZ - w.hall.start) * 0.079, 0.16, 1) : 1
  return walls * clamp(16 / (8.2 + distance), 0, 1)
}
