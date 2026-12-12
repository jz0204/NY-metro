import { bullet, color, ink, localTime, mph } from '../network.js'
import { brakeReadout, doorReadout } from '../cab.js'

// Heritage cars keep their working card clipped to a metal backing. Use
// the selected train's actual schedule/forecast in New York local time.
export function workCard(b) {
  const ax = 0.442,
    ay = 2.415,
    az = 0.271,
    ry = 0.858
  const put = (x, y, z, w, h, d, c, m, t, glow = 0) => {
    x *= 0.897
    y *= 0.897
    w *= 0.897
    h *= 0.897
    const px = ax + x * Math.cos(ry) + z * Math.sin(ry)
    const pz = az + z * Math.cos(ry) - x * Math.sin(ry)
    if (t) b.add('plane', px, ay + y, pz, w, h, 1, c, m, glow, t, 0, ry)
    else b.round(px, ay + y, pz, w, h, d, c, m, 0, '', 0, ry)
  }
  put(0, -0.085, -0.048, 0.092, 0.276, 0.075, 0x44453e, 0.36)
  put(0, 0, 0, 0.273, 0.246, 0.021, 0x4f4d40, 0.47)
  put(0, -0.005, 0.014, 0.243, 0.213, 0.006, 0xb6b4ac, 0.1)
  put(0, 0, 0.02, 0.248, 0.213, 0.012, 0xffffff, 0.017, 'monitor', 0.57)
  put(0.013, 0.108, 0.018, 0.143, 0.031, 0.019, 0x66615a, 0.62)
  put(0.013, 0.107, 0.027, 0.115, 0.016, 0.016, 0x212422, 0.42)
  put(0.013, 0.116, 0.037, 0.069, 0.018, 0.007, 0x9d9580, 0.86)
  put(0, -0.114, 0.023, 0.261, 0.008, 0.025, 0x696d6b, 0.84)
}

function stamp(c, str, x, y, sz, col, width, align = 'center', family = 'Arial') {
  c.textAlign = align
  c.textBaseline = 'middle'
  c.font = 'bold ' + sz + 'px ' + family
  c.fillStyle = col
  c.fillText(str, x, y, width)
}
function circle(c, x, y, r, col) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fillStyle = col
  c.fill()
}
function hhmm(t) {
  const m = Math.floor(localTime(t).second / 60)
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
}
export function cardTexture(view) {
  let c, key
  view.paint('monitor', 960, 828, (ctx) => {
    c = ctx
  })
  return function (s) {
    const { p, train } = s
    const first = Math.min(Math.max(0, p.stops.length - 7), Math.max(0, s.i - 1))
    if (key === first) return
    key = first
    const paper = c.createLinearGradient(0, 0, 960, 80)
    const fg = '#252927'
    for (const [x, g] of [
      [0, '#ddd8bb'],
      [0.325, '#f8f5dd'],
      [0.48, '#e2dec3'],
      [0.502, '#f9f5e0'],
      [0.525, '#f1eed9'],
      [1, '#dbd4b7'],
    ])
      paper.addColorStop(x, g)
    c.fillStyle = paper
    c.fillRect(0, 0, 960, 828)
    circle(c, 93, 101, 62, color(p.line))
    stamp(c, bullet(p.line), 93, 104, 81, ink(p.line), 95)
    stamp(c, 'NEW YORK CITY TRANSIT', 190, 76, 28, fg, 650, 'left', 'monospace')
    stamp(c, p.dest, 187, 136, 59, fg, 716, 'left')
    c.fillStyle = '#3e453e'
    c.fillRect(36, 195, 888, 50)
    stamp(c, 'STATION', 54, 220, 28, '#ece8d6', 300, 'left', 'monospace')
    stamp(c, 'ARRIVE', 716, 220, 27, '#ece8d6', 114, 'center', 'monospace')
    stamp(c, 'DEPART', 855, 220, 27, '#ece8d6', 114, 'center', 'monospace')
    for (let j = first; j < Math.min(p.stops.length, first + 7); j++) {
      const i = j - first,
        y = 283 + i * 70
      if (i % 2 === 1) {
        c.fillStyle = '#a39b712e'
        c.fillRect(34, y - 36, 890, 70)
      }
      stamp(c, view.data.stops[p.stops[j]][0], 52, y, 38, fg, 579, 'left')
      const times = train.times
      stamp(c, hhmm(times[j * 2]), 716, y, 36, fg, 114, 'center', 'monospace')
      stamp(
        c,
        j === p.stops.length - 1 ? 'END' : hhmm(times[j * 2 + 1]),
        855,
        y,
        36,
        fg,
        114,
        'center',
        'monospace',
      )
      c.fillStyle = '#646452'
      c.fillRect(36, y + 34, 888, 2)
    }
    c.fillStyle = '#66664f'
    for (const x of [36, 644, 785, 922]) c.fillRect(x, 201, 2, 537)
    stamp(c, 'RUN ' + train.id, 43, 778, 26, fg, 369, 'left', 'monospace')
    stamp(c, s.spec.cars + ' CARS     ' + s.spec.model, 917, 778, 26, fg, 391, 'right', 'monospace')
    view.images.get('monitor').needsUpdate = true
  }
}

export function classicPanel(b) {
  b.round(0.755, 2.26, 0.082, 0.527, 0.219, 0.137, 0x323530, 0.45, 0, 'skin3')
  b.round(0.755, 2.263, 0.145, 0.517, 0.207, 0.019, 0x171b1b, 0.31)
  for (const [i, x] of [0.592, 0.918].entries()) {
    b.disc(x, 2.269, 0.151, 0.185, 0x171717, 0, 0.22, 0.041)
    b.disc(x, 2.269, 0.17, 0.177, 0xa7a390, 0, 0.85, 0.022)
    b.disc(x, 2.269, 0.181, 0.165, 0x17191a, 0, 0.3, 0.021)
    b.add(
      'gauge',
      x,
      2.269,
      0.192,
      0.151,
      0.151,
      1,
      0xffffff,
      0.01,
      0.955,
      i ? 'pressureGauge' : 'speedGauge',
    )
    for (const dir of [-1, 1])
      for (const side of [-1, 1])
        b.disc(x + dir * 0.079, 2.269 + side * 0.076, 0.159, 0.011, 0x959485, 0, 0.64, 0.011)
    b.box(x, 2.361, 0.159, 0.169, 0.011, 0.051, 0x262923, 0.53)
  }
  b.round(0.755, 2.273, 0.16, 0.127, 0.151, 0.032, 0x424640, 0.37)
  b.add('plane', 0.755, 2.278, 0.178, 0.108, 0.12, 1, 0xffffff, 0, 0.86, 'instrument')
  for (const side of [-1, 1]) {
    b.disc(0.755 + side * 0.052, 2.346, 0.177, 0.009, 0x9a9682, 0, 0.72, 0.009)
    b.disc(0.755 + side * 0.052, 2.208, 0.177, 0.009, 0x9a9682, 0, 0.72, 0.009)
  }
}

function dial(c, psi, main, second) {
  c.save()
  c.translate(256, 256)
  const bg = c.createRadialGradient(-71, -103, 39, 0, 0, 262)
  bg.addColorStop(0, psi ? '#f8eac6' : '#343838')
  bg.addColorStop(0.87, psi ? '#e1ce9e' : '#1b2020')
  bg.addColorStop(1, psi ? '#6b5f41' : '#080907')
  c.fillStyle = bg
  c.fillRect(-256, -256, 512, 512)
  const fg = psi ? '#241e17' : '#f6ebc9'
  const span = Math.PI * 1.51
  const max = psi ? 160 : 80
  for (let i = 0; i <= 40; i++) {
    const angle = (i / 40 - 0.5) * span
    c.save()
    c.rotate(angle)
    c.fillStyle = !psi && i >= 30 ? '#dc672b' : fg
    c.fillRect(-2.5, -231, 5, i % 5 ? 21 : 41)
    c.restore()
    if (i % 5 === 0)
      stamp(c, String((i * max) / 40), Math.sin(angle) * 159, -Math.cos(angle) * 159, 36, fg, 71)
  }
  stamp(c, psi ? 'AIR' : 'MPH', 0, -76, 33, fg, 143)
  stamp(c, psi ? 'LB PER SQ IN' : 'SPEED', 0, 103, psi ? 20 : 25, fg, 170)
  if (psi) {
    stamp(c, 'PIPE', 0, 156, 18, '#911f15', 123)
    stamp(c, 'CYLINDER', 0, 185, 18, fg, 130)
  }
  function needle(v, col) {
    c.save()
    c.rotate((v / max - 0.5) * span)
    c.shadowColor = '#0008'
    c.shadowBlur = 7
    c.shadowOffsetY = 4
    c.fillStyle = col
    c.beginPath()
    c.moveTo(-13, 49)
    c.lineTo(-3, -216)
    c.lineTo(3, -216)
    c.lineTo(13, 49)
    c.closePath()
    c.fill()
    c.restore()
  }
  if (psi) needle(second, '#a5241c')
  needle(main, psi ? '#19191a' : '#ff912a')
  circle(c, 0, 0, 24, '#191915')
  circle(c, 0, 0, 16, '#8f8977')
  circle(c, 0, 0, 10, '#3b3832')
  const glass = c.createLinearGradient(0, -256, 0, 200)
  glass.addColorStop(0, '#ffffff33')
  glass.addColorStop(0.37, '#ffffff0c')
  glass.addColorStop(0.38, '#ffffff00')
  c.fillStyle = glass
  c.fillRect(-256, -256, 512, 512)
  c.restore()
}
export function classicInstruments(view) {
  let c, speedCtx, pressureCtx, lastSpeed, lastPressure, lastSignal
  view.paint('speedGauge', 512, 512, (ctx) => {
    speedCtx = ctx
  })
  view.paint('pressureGauge', 512, 512, (ctx) => {
    pressureCtx = ctx
  })
  view.paint('instrument', 348, 388, (ctx) => {
    c = ctx
  })
  return (s) => {
    const speed = Math.round(s.speed * mph * 4) / 4
    if (lastSpeed !== speed) {
      dial(speedCtx, false, speed)
      view.images.get('speedGauge').needsUpdate = true
      lastSpeed = speed
    }
    const { cylinder, pipe } = brakeReadout(s)
    if (lastPressure !== cylinder) {
      dial(pressureCtx, true, cylinder, pipe)
      view.images.get('pressureGauge').needsUpdate = true
      lastPressure = cylinder
    }
    const door = doorReadout(s),
      stopped = cylinder > 0,
      powered = s.applied > 0.01
    const id = [door, stopped, powered].join()
    if (lastSignal === id) return
    lastSignal = id
    c.fillStyle = '#121411'
    c.fillRect(0, 0, 348, 388)
    const rows = [
      [door, door === 'INTERLOCK' ? '#a4eb89' : '#ffa533'],
      ['BRAKE', stopped ? '#ff7251' : '#784936'],
      ['POWER', powered ? '#ffd784' : '#655739'],
    ]
    for (const [i, [label, col]] of rows.entries()) {
      const y = 10 + i * 126
      c.fillStyle = col
      c.fillRect(11, y, 326, 111)
      stamp(c, label, 174, y + 60, 47, '#251e16', 306, 'center', 'monospace')
      for (let j = 0; j < 110; j += 4) {
        c.fillStyle = '#0104021e'
        c.fillRect(11, y + j, 326, 1)
      }
    }
    view.images.get('instrument').needsUpdate = true
  }
}
