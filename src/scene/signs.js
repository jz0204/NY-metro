import { stationStyle } from './architecture'
import { blueFloor, doorwayLabels } from './r211.js'
import { RepeatWrapping } from 'three'
import { color, bullet, ink, mph, vintage } from '../network'
import { stationDisplay } from '../connections'
import { switches, brakeReadout, doorReadout } from '../cab.js'
import { classicInstruments, cardTexture } from './classic'

function fill(ctx, x, y, w, h, col) {
  ctx.fillStyle = col
  ctx.fillRect(x, y, w, h)
}
function text(ctx, label, x, y, size, col = 'white', align = 'left', max = 2048, font = 'Arial') {
  ctx.font = 'bold ' + size + 'px ' + font
  ctx.fillStyle = col
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y, max)
}
function badge(ctx, line, x, y, r) {
  if (line === 'S') line = 'GS'
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color(line)
  ctx.fill()
  text(ctx, bullet(line), x, y + 2, r * 1.3, ink(line), 'center', r * 1.6)
}
export function stationSign(view, id, small = false) {
  const name = view.data.stops[id][0]
  return view.paint('station' + id + small, 1024, 144, (c, w, h) => {
    fill(c, 0, 0, w, h, '#101113')
    fill(c, 0, 9, w, 4, '#eeeff2')
    text(c, name, 24, h * 0.555, 86, 'white', 'left', small ? 960 : 820)
    if (!small) badge(c, (view.localServices?.get(id) ?? view.sim.p).line, 938, 77, 51)
  })
}

// A rolling strip map keeps nearby stops legible on long routes. Earlier
// cars carry a printed map and the newer train families use highlighted LEDs.
function stripMap(view, c) {
  const { p, i, aligned } = view.sim
  const paper = vintage(p.line)
  const lcd = view.sim.spec.model.startsWith('R211')
  const count = Math.min(lcd ? 9 : 13, p.stops.length)
  const first = Math.min(p.stops.length - count, Math.max(0, i - 2))
  const bg = lcd ? '#0b0e10' : '#e7e6df',
    fg = lcd ? '#fcfcfb' : '#15171a'
  fill(c, 0, 0, 2048, 224, bg)
  badge(c, p.line, 88, 111, 69)
  const route = view.data.routes[p.line]
  text(c, route, 215, 39, 46, fg, 'left', 739)
  const notice = paper ? 'To ' + p.dest : (aligned ? 'At  ' : 'Next  ') + view.data.stops[p.stops[i]][0]
  text(c, notice, 2005, 38, 48, lcd ? '#ffd365' : fg, 'right', 965)
  fill(c, 203, 106, 1761, 15, color(p.line))
  const spacing = 1757 / Math.max(1, count - 1)
  for (let j = 0; j < count; j++) {
    const at = first + j,
      x = 205 + j * spacing
    const active = at === i && !paper
    const passed = at < i && !paper
    const label = view.data.stops[p.stops[at]][0]
    const width = Math.min(260, spacing * 1.374)
    const y = j % 2 ? 195 : 152
    if (active) {
      c.shadowColor = '#ffaa0d'
      c.shadowBlur = 12
    }
    c.beginPath()
    c.arc(x, 113, active ? 18 : 12, 0, 2 * Math.PI)
    c.fillStyle = active ? '#ffb926' : passed ? '#868989' : paper ? '#fff' : '#3edf6b'
    c.fill()
    c.shadowBlur = 0
    c.lineWidth = 5
    c.strokeStyle = fg
    c.stroke()
    const labelX = Math.max(152 + width / 2, Math.min(2030 - width / 2, x))
    if (j % 2) fill(c, x - 1, 125, 2, 45, passed ? '#797b7b' : '#505758')
    text(c, label, labelX, y, active ? 31 : 25, passed ? '#777b7b' : fg, 'center', width)
  }
  view.stripStop = i
  view.stripAligned = aligned
}

export function routeSigns(view, p, spec, numbers, prefix = '') {
  const paint = (name, w, h, draw) => view.paint(prefix + name, w, h, draw, !!prefix)
  paint('disc', 256, 256, (c) => {
    fill(c, 0, 0, 256, 256, '#13171b')
    if (/^R(14|16|17|18)/.test(spec.model)) {
      const led =
        spec.model === 'R143'
          ? '#a6ff7a'
          : spec.model === 'R188' || spec.model === 'R142A'
            ? '#ff8c38'
            : '#ff3a22'
      c.beginPath()
      if (p.line.endsWith('X')) {
        c.moveTo(128, 11)
        c.lineTo(245, 128)
        c.lineTo(128, 245)
        c.lineTo(11, 128)
        c.closePath()
      } else c.arc(128, 128, 107, 0, Math.PI * 2)
      c.strokeStyle = led
      c.shadowColor = led
      c.shadowBlur = 12
      c.lineWidth = 11
      c.stroke()
      text(c, bullet(p.line), 128, 141, p.line.endsWith('X') ? 146 : 172, led, 'center', 154)
      c.shadowBlur = 0
      for (let i = 0; i < 256; i += 6) {
        fill(c, 0, i, 256, 1.38, '#191412')
        fill(c, i, 0, 1.38, 256, '#191412')
      }
      return
    }
    badge(c, p.line, 128, 128, 124)
    if (spec.model.startsWith('R211')) {
      for (let y = 0; y < 256; y += 5) fill(c, 0, y, 256, 0.81, '#171819')
      for (let x = 0; x < 256; x += 5) fill(c, x, 0, 0.8, 256, '#18191a')
    }
  })
  if (spec.model.startsWith('R211'))
    paint('terminus', 768, 202, (c) => {
      fill(c, 0, 0, 768, 202, '#0c0e10')
      const dest = p.dest.toUpperCase().split(/[–-]/)
      if (dest.length === 1 && dest[0].length > 10) {
        const title = dest[0]
        const split = title.indexOf(' ', Math.max(0, title.length / 2 - 4))
        if (split > 0) dest.splice(0, 1, title.slice(0, split), title.slice(split + 1))
      }
      if (dest.length === 1) text(c, dest[0], 384, 102, 118, '#fffdeb', 'center', 720, 'monospace')
      else {
        text(c, dest[0], 384, 55, 92, '#fffdeb', 'center', 718, 'monospace')
        text(c, dest.slice(1).join('–'), 384, 151, 92, '#fffdeb', 'center', 718, 'monospace')
      }
      for (let y = 0; y < 202; y += 7) fill(c, 0, y, 768, 1.8, '#17191b')
      for (let x = 0; x < 768; x += 7) fill(c, x, 0, 1.5, 202, '#18191b')
    })
  paint('destination', 1024, 128, (c) => {
    fill(c, 0, 0, 1024, 128, '#090b0c')
    if (/^R(62|68)/.test(spec.model)) {
      badge(c, p.line, 84, 64, 58)
      text(c, p.dest, 574, 68, 95, '#f3efd9', 'center', 843)
      for (const x of [8, 158, 1013]) fill(c, x, 0, 3, 128, '#666361')
      return
    }
    const lamp = spec.model === 'R46' ? '#c9db8c' : spec.model.startsWith('R211') ? '#fafff1' : '#ffbe58'
    text(c, bullet(p.line) + '  ' + p.dest.toUpperCase(), 512, 66, 92, lamp, 'center', 980, 'monospace')
    for (let i = 0; i < 128; i += 5) fill(c, 0, i, 1024, 1.1, '#151412')
    for (let i = 0; i < 1024; i += 5) fill(c, i, 0, 1.1, 128, '#151412')
  })
  for (let car = 0; car < spec.cars; car++) {
    const number = numbers?.[car] ?? 7811 + car
    paint('number' + car, 512, 128, (c) => {
      fill(c, 0, 0, 512, 128, '#17191b')
      text(c, String(number), 256, 69, 124, '#fff', 'center')
    })
  }
}

export function trainSigns(view) {
  const { p, spec } = view.sim
  routeSigns(view, p, spec, view.numbers)
  if (spec.model.startsWith('R211')) {
    view.paint('blueFloor', 1024, 1024, blueFloor)
    const floor = view.images.get('blueFloor')
    floor.wrapS = floor.wrapT = RepeatWrapping
    doorwayLabels(view.paint.bind(view))
  }
  view.paint('medallion', 256, 256, (c) => {
    fill(c, 0, 0, 256, 256, '#17191c')
    c.beginPath()
    c.arc(128, 128, 121, 0, Math.PI * 2)
    c.fillStyle = '#f0f1f5'
    c.fill()
    text(c, 'MTA', 128, 99, 72, '#153e7b', 'center', 154)
    text(c, 'New York City', 128, 153, 26, '#21242b', 'center', 198)
    text(c, 'Subway', 128, 184, 26, '#21242b', 'center', 192)
  })
  view.paint('flag', 300, 160, (c) => {
    fill(c, 0, 0, 300, 160, '#fff')
    for (let i = 0; i < 13; i += 2) fill(c, 0, (i * 160) / 13, 300, 160 / 13, '#c92731')
    fill(c, 0, 0, 120, 86, '#162e63')
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 6 - (i % 2); j++) fill(c, 8 + 20 * j + 10 * (i % 2), 5 + 9 * i, 3, 3, 'white')
  })
  view.paint('logo', 256, 256, (c) => {
    fill(c, 0, 0, 256, 256, '#cad0d5')
    c.fillStyle = '#154881'
    c.beginPath()
    c.arc(128, 128, 125, 0, 2 * Math.PI)
    c.fill()
    text(c, 'MTA', 124, 109, 94, '#fff', 'center', 212)
    text(c, 'New York City', 128, 170, 26, '#fff', 'center')
    text(c, 'Subway', 128, 198, 26, '#fff', 'center')
  })
  view.paint('caution', 768, 96, (c) => {
    fill(c, 0, 0, 768, 96, '#141414')
    text(c, 'Do not lean on door', 384, 50, 61, '#fff', 'center')
  })
  view.paint('strip', 2048, 224, (c) => stripMap(view, c))
  view.paint('grille', 192, 326, (c, w, h) => {
    fill(c, 0, 0, w, h, '#aeada3')
    for (let j = 0; j < 45; j++)
      for (let i = 0; i < 23; i++) {
        c.fillStyle = '#3c3d37'
        c.beginPath()
        c.arc(5 + i * 8 + 4 * (j % 2), 5 + j * 7, 2.69, 0, 2 * Math.PI)
        c.fill()
      }
  })
  view.paint('seatInfo', 444, 266, (c, w, h) => {
    fill(c, 0, 0, w, h, '#e8e8dc')
    fill(c, 6, 6, w - 12, h - 12, '#15447c')
    text(c, 'Priority seating', 222, 63, 55, '#fff', 'center', 396)
    text(c, 'Please offer this seat to', 222, 130, 32, '#fff', 'center', 401)
    text(c, 'those who need it.', 222, 176, 36, '#fff', 'center', 391)
    fill(c, 28, 215, w - 56, 4, '#88b1d5')
  })
  view.paint('standClear', 768, 132, (c) => {
    fill(c, 0, 0, 768, 132, '#161717')
    fill(c, 0, 4, 768, 9, '#e8ac20')
    text(c, 'Stand clear of closing doors', 384, 74, 56, '#fff', 'center', 735)
  })
  for (const side of ['warning', 'safety'])
    view.paint(side, 896, 256, (c) => {
      const yellow = side === 'warning'
      fill(c, 0, 0, 896, 256, '#eae9e3')
      fill(c, 9, 9, 878, 238, '#171a1a')
      fill(c, 15, 15, 866, 226, '#eae9e3')
      fill(c, 15, 15, 866, 77, yellow ? '#f1bb29' : '#b52621')
      text(c, yellow ? 'BE ALERT' : 'FOR YOUR SAFETY', 41, 57, 57, yellow ? '#141920' : '#fff')
      text(c, yellow ? 'Watch the gap' : 'Do not hold', 41, 140, 76, '#161919')
      text(c, yellow ? 'when leaving the train' : 'the doors open', 43, 206, 53, '#161919')
      c.strokeStyle = '#ba1d20'
      c.lineWidth = 16
      c.beginPath()
      c.arc(746, 160, 56, 0, Math.PI * 2)
      c.moveTo(706, 120)
      c.lineTo(786, 200)
      c.stroke()
      fill(c, 721, 132, 16, 55, '#191919')
      fill(c, 755, 132, 16, 55, '#191919')
    })
  view.paint('greenway', 1024, 288, (c) => {
    fill(c, 0, 0, 1024, 288, '#ebecd1')
    for (const [x, y, r, col] of [
      [158, 85, 72, '#e46139'],
      [310, 303, 185, '#83ad71'],
      [112, 336, 226, '#115847'],
      [352, 333, 137, '#143f3e'],
    ]) {
      c.fillStyle = col
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    text(c, 'Take the long way.', 473, 95, 64, '#09443e', 'left', 502, 'Georgia')
    text(c, 'WALK THE WATERFRONT', 478, 206, 31, '#2a5349')
    fill(c, 477, 156, 502, 3, '#246250')
  })
  view.paint('art', 1024, 288, (c) => {
    fill(c, 0, 0, 1024, 288, '#181d26')
    text(c, 'ART AFTER DARK', 31, 97, 97, '#ffe8c5', 'left', 708)
    fill(c, 38, 164, 627, 3, '#fd8857')
    text(c, 'Late nights at the gallery    /    Fridays', 39, 216, 32, '#fbf6de')
    for (let i = 1; i < 20; i++) {
      c.beginPath()
      c.moveTo(818 + i * 13, 305)
      c.lineTo(931 - i * 12, -50)
      c.lineWidth = 7
      c.strokeStyle = i % 3 ? '#ea673b' : '#fff2a4'
      c.stroke()
    }
  })
  view.paint('skyline', 1024, 288, (c) => {
    fill(c, 0, 0, 1024, 288, '#e5ac36')
    text(c, 'Bridge to bridge.', 34, 96, 83, '#273648', 'left', 730, 'Georgia')
    text(c, 'FIVE BOROUGHS   /   ONE CITY', 38, 210, 33, '#273648')
    for (let i = 0; i < 18; i++) {
      const h = 76 + Math.sin(i * 4.19) * 53 + i * 9
      fill(c, 691 + i * 21, 287 - h, 35, h, i % 2 ? '#203b58' : '#275a79')
      for (let j = 0; j < 5; j++) fill(c, 699 + i * 21, 298 - h + j * 12, 8, 6, '#e7bb6a')
    }
  })
  view.paint('intercom', 220, 580, (c) => {
    fill(c, 0, 0, 220, 580, '#302d29')
    fill(c, 4, 5, 212, 571, '#bdb9ac')
    fill(c, 8, 9, 204, 68, '#bf2f21')
    text(c, 'EMERGENCY', 110, 43, 32, '#fff', 'center', 193)
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 15; i++) fill(c, 30 + i * 11, 106 + j * 11, 6, 6, '#333331')
    fill(c, 9, 288, 202, 86, '#151b1d')
    text(c, 'INTERCOM', 110, 312, 33, 'white', 'center')
    text(c, 'Push to speak', 110, 351, 24, '#e8dfce', 'center')
    for (const [r, col] of [
      [59, '#222428'],
      [52, '#e9d5a9'],
      [42, '#b52014'],
    ]) {
      c.fillStyle = col
      c.beginPath()
      c.arc(110, 460, r, 0, 7)
      c.fill()
    }
  })
  view.paint('ad', 1024, 288, (c) => {
    fill(c, 0, 0, 1024, 288, '#063660')
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = ['#f59d47', '#da5535', '#912321', '#ecb45f', '#e3e0c4'][i]
      c.lineWidth = 29
      c.beginPath()
      c.arc(892, 275, 144 + 31 * i, 0, Math.PI * 2)
      c.stroke()
    }
    text(c, 'The city is yours.', 38, 108, 83, '#f8f5df')
    text(c, 'NEW YORK   /   FIVE BOROUGHS', 43, 205, 31)
  })
  view.paint('poster', 512, 768, (c) => {
    fill(c, 0, 0, 512, 768, '#e15a39')
    for (let i = 0; i < 15; i++) {
      c.fillStyle = i % 2 ? '#e8603f' : '#192747'
      c.beginPath()
      c.arc(248, 596 - i * 12, 310 - i * 19, Math.PI, Math.PI * 2)
      c.fill()
    }
    text(c, 'NEW YORK', 24, 101, 108, '#fbf3d6', 'left', 460)
    text(c, 'CITY STAGES', 26, 195, 80, '#fbf3d6', 'left', 460)
    text(c, 'Live music  /  All season', 25, 690, 39, '#fbf3d6', 'left', 460)
  })
  view.paint('tactile', 128, 1024, (c) => {
    fill(c, 0, 0, 128, 1024, '#fbb522')
    for (let i = 8; i < 128; i += 16)
      for (let j = 5; j < 1024; j += 12) {
        c.fillStyle = '#9d6610'
        c.beginPath()
        c.arc(i, j, 4.6, 0, 7)
        c.fill()
        c.fillStyle = '#ffd64a'
        c.beginPath()
        c.arc(i - 1, j - 1, 3.6, 0, 7)
        c.fill()
      }
  })
  view.paint('exit', 512, 128, (c) => {
    fill(c, 0, 0, 512, 128, '#131316')
    fill(c, 0, 0, 178, 128, '#c50f19')
    text(c, 'Exit', 20, 69, 75)
    text(c, '↑   Stairs', 194, 68, 59)
  })
}
export function instruments(view) {
  if (vintage(view.sim.p.line)) return classicInstruments(view)
  let ctx
  view.paint('instrument', 640, 224, (c) => {
    ctx = c
  })
  let last = ''
  return (s) => {
    const speed = Math.round(s.speed * mph)
    const door = doorReadout(s)
    const { cylinder } = brakeReadout(s)
    const code = [speed, cylinder, door].join()
    if (last === code) return
    last = code
    const c = ctx
    fill(c, 0, 0, 640, 224, '#101919')
    for (let k = 0; k < 2; k++) {
      const x = 114 + k * 414
      c.beginPath()
      c.arc(x, 112, 101, 0, Math.PI * 2)
      c.lineWidth = 5
      c.strokeStyle = '#454947'
      c.stroke()
      const value = k ? cylinder / 80 : speed / 80
      for (let i = 0; i <= 40; i++) {
        c.save()
        c.translate(x, 112)
        c.rotate((i / 40 - 0.5) * 4.45)
        fill(c, -1.6, -94, 3, i % 5 ? 7 : 16, i > 33 ? '#ea5930' : '#dbd6bd')
        if (i % 5 === 0) text(c, i * 2, 0, -63, 16, '#dbd6bd', 'center')
        c.restore()
      }
      c.save()
      c.translate(x, 112)
      c.rotate((value - 0.5) * 4.45)
      fill(c, -2, -78, 4, 94, '#ff5e2c')
      c.restore()
      text(c, k ? 'BRAKE PSI' : 'MPH', x, 150, 14, '#d5d2c0', 'center')
    }
    text(c, String(speed).padStart(2, '0'), 320, 95, 87, '#a9f9bc', 'center', 128, 'monospace')
    text(c, door, 320, 166, 23, door !== 'INTERLOCK' ? '#ffb83d' : '#adf6a3', 'center')
    view.images.get('instrument').needsUpdate = true
  }
}

function renderBoard(c, w, h, rows) {
  fill(c, 0, 0, w, h, '#07090b')
  fill(c, 18, 13, w - 36, 62, '#24292e')
  text(c, 'Next trains', 45, 46, 38, '#f0f1ee')
  text(c, 'New York City Subway', w - 43, 46, 34, '#e1e3e6', 'right')
  rows.forEach(([line, dest, eta, source], index) => {
    const y = 141 + index * 118
    badge(c, line, 87, y, 46)
    text(c, dest, 168, y, 68, '#ffc672', 'left', 872, 'monospace')
    text(c, eta, w - 247, y, 66, '#ffc672', 'right', 246, 'monospace')
    text(c, source, w - 44, y, 39, source === 'Live' ? '#8ae2a2' : '#d4d7d7', 'right', 189)
  })
  fill(c, 32, 198, w - 64, 2, '#505150')
  if (rows.length < 2) text(c, 'Stand back from the platform edge', 45, 264, 51, '#fae9b7')
  for (let x = 0; x < w; x += 6) fill(c, x, 81, 1, h - 87, '#06080b4a')
  for (let y = 81; y < h - 8; y += 6) fill(c, 0, y, w, 1, '#06080b4a')
}

export function refreshBoards(view) {
  if (view.stripStop !== view.sim.i || view.stripAligned !== view.sim.aligned) {
    const image = view.images.get('strip')
    if (image) {
      stripMap(view, image.image.getContext('2d'))
      image.needsUpdate = true
      view.dirty = true
    }
  }
  if (!view.boards?.size) return
  const s = view.sim,
    wall = Date.now() / 1000
  const state = [s.i, s.aligned, s.open, Math.floor(wall / 4), s.departures?.wall].join()
  if (view.boardState === state) return
  view.boardState = state
  for (const [id, last] of view.boards) {
    const index = s.p.stops.indexOf(id)
    if (index < 0 || Math.abs(s.p.dist[index] - s.d) > 620) continue
    const rows = stationDisplay(s, id, wall, view.localServices?.get(id))
    const signature = JSON.stringify(rows)
    if (last === signature) continue
    const tex = view.images.get('countdown' + id)
    const canvas = tex.image
    renderBoard(canvas.getContext('2d'), canvas.width, canvas.height, rows)
    tex.needsUpdate = true
    view.boards.set(id, signature)
    view.dirty = true
  }
}

// Platform wayfinding is laid out from station metadata, including transfers
// between the different lines of a complex.
export function wayfinding(view, id, street) {
  const p = view.localServices?.get(id) ?? view.sim.p,
    info = view.data.stationInfo?.[id]
  const near = info?.[p.direction === 'N' ? 3 : 4]
  const without = (a) => a !== p.line && a !== 'SIR'
  const connections = info?.[5].filter(without) || []
  const name = view.data.stops[id][0]
  const dir = view.paint('direction' + id, 1536, 284, (c, w, h) => {
    fill(c, 0, 0, w, h, '#101114')
    fill(c, 0, 12, w, 6, '#ddd')
    badge(c, p.line, 133, 154, 98)
    text(c, near && near !== 'Last Stop' ? near + ' bound' : name, 267, 94, 76, '#fff', 'left', w - 310)
    text(c, 'To ' + p.dest, 267, 211, 65, '#f3f4f4', 'left', w - 322)
    text(c, '→', 1441, 144, 111, '#fff', 'center')
  })
  const transfer = view.paint('connection' + id, 1536, 222, (c, w, h) => {
    fill(c, 0, 0, w, h, '#101114')
    fill(c, 0, 9, w, 5, '#ddd')
    fill(c, 0, 15, 302, h - 15, '#b6201e')
    text(c, 'Exit', 30, 122, 112)
    text(c, '↑', 248, 118, 124, '#fff', 'center')
    if (connections.length) {
      text(c, 'Transfer', 339, 119, 82)
      connections.slice(0, 7).forEach((l, j) => badge(c, l, 757 + j * 117, 116, 49))
    } else {
      text(c, name, 347, 119, 86, '#fff', 'left', w - 401)
    }
  })
  const mosaic = view.paint('mosaic' + id, 1840, 286, (c, w, h) => {
    const style = stationStyle(view.data, id)
    const tone = style.classic ? '#181c1d' : '#233141'
    if (style.classic) {
      const color = '#' + style.main.toString(16).padStart(6, '0')
      fill(c, 0, 0, w, h, color)
      fill(c, 24, 23, w - 48, h - 46, tone)
      text(c, name.replaceAll('-', ' – ').toUpperCase(), w * 0.5, h * 0.54, 134, '#f1eee3', 'center', w - 138)
      for (let y = 0; y < h; y += 24)
        for (let x = 0; x < w; x += 24) {
          c.fillStyle = 'rgba(65,71,79,' + (0.08 + 0.19 * Math.cos(13 * x + 28 * y) ** 4) + ')'
          c.fillRect(x, y, 23, 23)
          c.strokeStyle = '#07070777'
          c.lineWidth = 1.3
          c.strokeRect(x, y, 24, 24)
        }
      return
    }
    fill(c, 0, 0, w, h, tone)
    for (let i = 0; i < 18; i++) {
      c.strokeStyle = ['#dfcf9b', '#d6cab7', '#566c6a', '#1c3935'][Math.floor(i / 5)]
      c.lineWidth = 3
      c.strokeRect(i * 2 + 1, i * 2 + 1, w - i * 4 - 2, h - i * 4 - 2)
    }
    text(
      c,
      name.replaceAll('-', ' – ').toUpperCase(),
      w * 0.5,
      h * 0.528,
      132,
      '#f2e6c7',
      'center',
      w - 198,
      'Georgia,serif',
    )
    for (let y = 0; y < h; y += 17)
      for (let x = 0; x < w; x += 17) {
        c.fillStyle = 'rgba(66, 41, 14,' + (0.056 + 0.13 * Math.sin(17 * x + 22 * y) ** 4) + ')'
        c.fillRect(x, y, 16, 16)
        c.strokeStyle = '#171d2377'
        c.lineWidth = 1.3
        c.strokeRect(x, y, 17, 17)
      }
  })
  const board = view.paint('countdown' + id, 1536, 338, (c, w, h) => {
    const rows = stationDisplay(view.sim, id, Date.now() / 1000, p)
    view.boards ??= new Map()
    view.boards.set(id, JSON.stringify(rows))
    renderBoard(c, w, h, rows)
  })
  const art = view.paint('cityGuide', 768, 1080, (c, w, h) => {
    fill(c, 0, 0, w, h, '#e4e4d7')
    fill(c, 0, 0, w, 157, '#14181c')
    text(c, 'Subway Map', 39, 86, 73)
    for (let i = 0; i < 72; i++) {
      fill(c, 0, i * 15 + 176, w, 2, '#d1d2c7')
      fill(c, i * 15, 157, 2, h, '#d1d2c7')
    }
    c.save()
    c.beginPath()
    c.rect(0, 157, w, h - 192)
    c.clip()
    c.translate(351, 554)
    c.rotate(-0.318)
    c.scale(0.081, 0.081)
    c.translate(-1670, -1779)
    c.lineCap = 'round'
    for (const [key, patterns] of Object.entries(view.data.byLine)) {
      const route = patterns[0]
      if (!route) continue
      c.lineWidth = 68
      c.strokeStyle = color(key)
      c.beginPath()
      for (const [x, y] of route.path) c.lineTo(x, y)
      c.stroke()
      for (const sid of route.stops) {
        const [, x, y] = view.data.stops[sid]
        c.beginPath()
        c.fillStyle = '#faf9ea'
        c.arc(x, y, 22, 0, 7)
        c.fill()
      }
    }
    c.restore()
    fill(c, 0, h - 47, w, 47, '#14181c')
    text(c, 'New York City', 21, h - 22, 25)
  })
  const exit = view.paint('exitGate' + (street ?? ''), 1024, 256, (c, w, h) => {
    fill(c, 0, 0, w, h, '#121314')
    fill(c, 0, 13, w, 6, '#eee')
    fill(c, 0, 19, 350, h, '#cc241d')
    text(c, 'Exit', 50, 148, 135)
    const [first, second] = (street || 'Street').split(' & ')
    text(c, '↑', 392, 143, 110)
    if (second) {
      text(c, first, 512, 85, 80, 'white', 'left', w - 538)
      text(c, second, 512, 185, 77, 'white', 'left', w - 538)
    } else text(c, first, 512, 144, 102, 'white', 'left', w - 538)
  })
  const fare = view.paint('fare', 480, 968, (c, w, h) => {
    fill(c, 0, 0, w, h, '#26343b')
    fill(c, 0, 9, w, 93, '#0b151d')
    text(c, 'Fares & tickets', 25, 55, 54)
    fill(c, 33, 151, 412, 319, '#0e1112')
    fill(c, 48, 168, 382, 279, '#12638a')
    text(c, 'Welcome', 239, 240, 56, '#efefef', 'center')
    fill(c, 96, 338, 287, 73, '#ffcb25')
    text(c, 'Touch to start', 240, 377, 30, '#111113', 'center')
    for (let i = 0; i < 4; i++) {
      fill(c, 46, 514 + i * 87, 222, 52, '#111516')
      fill(c, 57, 524 + i * 87, 197, 5, '#95948c')
      fill(c, 289, 514 + i * 87, 36, 36, '#acb2af')
      fill(c, 374, 527 + i * 87, 38, 11, '#68ee8e')
    }
    fill(c, 0, 885, w, 55, '#e3af1e')
  })
  return { dir, transfer, mosaic, board, art, exit, fare }
}

export function cockpitLabels(view) {
  const { p, spec } = view.sim
  const print = (name, label, width = 440) => {
    view.paint(name, width, 96, (c, w, h) => {
      fill(c, 0, 0, w, h, '#11181c')
      c.strokeStyle = '#8a918c'
      c.lineWidth = 4
      c.strokeRect(4, 4, w - 8, h - 8)
      text(c, label, w / 2, h * 0.54, 63, '#f5f3dc', 'center', w - 47)
    })
  }
  print('open', 'OPEN', 209)
  print('close', 'CLOSE', 239)
  print('doors', 'DOORS', 272)
  print('horn', 'HORN', 254)
  print('power', 'POWER', 308)
  print('brake', 'BRAKE', 308)
  print('cabType', spec.model + '  /  ' + (p.direction === 'N' ? 'NORTH' : 'SOUTH'), 563)
  print('lever', 'CONTROLLER', 577)
  view.paint('switches', 1280, 190, (c, w, h) => {
    fill(c, 0, 0, w, h, '#202525')
    switches.forEach(([, n], j) => {
      const x = 160 * j + 80
      text(c, n, x, 89, 38, '#f4f1d9', 'center', 144)
      fill(c, x - 59, 135, 118, 4, '#bdbeb2')
      fill(c, x + 79, 2, 1, h - 4, '#727871')
    })
  })
  view.paint('radio', 750, 920, (c, w, h) => {
    fill(c, 0, 0, w, h, '#151c20')
    for (let i = 0; i < 17; i++) {
      fill(c, 50, 57 + i * 18, 360, 9, '#010307')
      fill(c, 50, 61 + i * 18, 360, 2, '#373e40')
    }
    fill(c, 442, 52, 249, 282, '#0b0d0f')
    fill(c, 456, 64, 221, 256, '#303636')
    text(c, 'NYCT', 568, 142, 56, '#d1d4ce', 'center')
    text(c, 'RADIO', 568, 220, 31, '#b1bac2', 'center')
    fill(c, 42, 392, 655, 144, '#06080a')
    fill(c, 61, 409, 614, 103, '#6a9180')
    text(c, 'CH 03      ' + spec.model, 84, 464, 64, '#12191a', 'left', 560, 'monospace')
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        const x = 49 + i * 109,
          y = 592 + 91 * j
        fill(c, x, y, 95, 77, '#080c0d')
        fill(c, x + 4, y + 3, 83, 70, i === 5 && j === 2 ? '#995029' : '#565b5a')
        text(c, (i + j * 6 + 1).toString().padStart(2, '0'), x + 47, y + 40, 35, '#eee', 'center')
      }
  })
  view.paint('leverPlate', 448, 704, (c, w, h) => {
    fill(c, 0, 0, w, h, '#242728')
    for (let i = 0; i < 11; i++) {
      const y = 50 + i * 60
      fill(c, 30, y, i === 5 ? 74 : 39, 6, i <= 4 ? '#f1c263' : '#d8d7d2')
      fill(c, 348, y, 43, 6, '#d8d7d2')
      text(c, i < 5 ? 'P' + (5 - i) : i === 5 ? 'N' : 'B' + (i - 5), 124, y, 37, '#eeefdd', 'center')
    }
    fill(c, 198, 47, 101, 605, '#080a0c')
  })
}

export function panelMonitor(view) {
  if (vintage(view.sim.p.line)) return cardTexture(view)
  let c, last
  view.paint('monitor', 1000, 642, (ctx) => {
    c = ctx
  })
  return function (s) {
    const left = Math.round(Math.max(0, s.remaining))
    const key = [left, s.i, s.power, s.open, s.assist, Math.round(s.speed * mph)].join()
    if (last === key) return
    last = key
    const stop = view.data.stops[s.p.stops[s.i]][0]
    fill(c, 0, 0, 1000, 642, '#091217')
    fill(c, 0, 0, 1000, 106, '#164153')
    text(c, s.spec.model + '   /   TRAIN STATUS', 39, 55, 43, '#c7f4fa')
    text(c, s.assist ? 'ASSIST' : 'MANUAL', 962, 55, 36, '#a3ebca', 'right')
    badge(c, s.p.line, 104, 206, 64)
    text(c, s.p.dest, 211, 209, 58, '#fff', 'left', 723)
    fill(c, 39, 303, 912, 2, '#405156')
    text(c, s.aligned ? 'AT STATION' : 'NEXT STATION', 43, 365, 36, '#91afba')
    text(c, stop, 41, 433, 56, '#effbf9', 'left', 657)
    text(c, Math.round(left * 3.281) + ' FT', 953, 428, 49, '#a1ffc4', 'right', 220, 'monospace')
    for (let i = 0; i < 11; i++)
      fill(
        c,
        42 + 84 * i,
        524,
        74,
        53,
        i === s.power + 5 ? (i < 5 ? '#e47b54' : i === 5 ? '#c9c4a8' : '#57d39f') : '#354449',
      )
    text(c, 'BRAKE', 42, 606, 26, '#f09c76')
    text(c, 'COAST', 500, 606, 26, '#dbcfa4', 'center')
    text(c, 'POWER', 947, 606, 26, '#8bfaba', 'right')
    view.images.get('monitor').needsUpdate = true
  }
}
