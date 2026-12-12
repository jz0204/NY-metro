import { TrackMap, drawConsist } from './infrastructure.js'
import { color, family, bullet, ink, point, stateAt, now, clamp, unzip } from './network.js'

export function project(lng, lat) {
  return [
    (((lng + 180) / 360) * 4096 - 1206) * 4096,
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 2048 - 1539) * 4096,
  ]
}
const labels = [
  ['Hudson River', -74.011, 40.757, -61],
  ['East River', -73.967, 40.737, -69],
  ['East River', -73.945, 40.79, -52],
  ['New York Harbor', -74.034, 40.674, 0],
  ['Central Park', -73.966, 40.782, 'park'],
  ['Prospect Park', -73.969, 40.66, 'park'],
  ['Manhattan', -73.99, 40.767],
  ['Queens', -73.911, 40.746],
  ['Brooklyn', -73.951, 40.695],
  ['The Bronx', -73.886, 40.853],
  ['Staten Island', -74.134, 40.581],
  ['Midtown', -73.977, 40.757],
  ['Chelsea', -74.001, 40.746],
  ['Greenwich Village', -73.999, 40.732],
  ["Hell's Kitchen", -73.996, 40.764],
  ['Upper West Side', -73.979, 40.786],
  ['Upper East Side', -73.958, 40.774],
  ['SoHo', -74.002, 40.724],
  ['Lower East Side', -73.986, 40.716],
  ['Tribeca', -74.011, 40.717],
  ['Chinatown', -73.998, 40.715],
  ['East Village', -73.979, 40.727],
  ['West Village', -74.007, 40.735],
  ['Gramercy', -73.981, 40.737],
  ['Murray Hill', -73.974, 40.748],
  ['Kips Bay', -73.977, 40.741],
  ['Financial District', -74.01, 40.707],
  ['Greenpoint', -73.949, 40.73],
  ['Long Island City', -73.945, 40.745],
  ['Sunnyside', -73.924, 40.741],
  ['Astoria', -73.922, 40.768],
  ['Roosevelt Island', -73.951, 40.761],
  ['Williamsburg', -73.954, 40.714],
  ['East Williamsburg', -73.935, 40.71],
  ['Brooklyn Heights', -73.995, 40.696],
  ['Dumbo', -73.988, 40.703],
  ['Clinton Hill', -73.966, 40.688],
  ['Bedford–Stuyvesant', -73.937, 40.686],
  ['Bushwick', -73.919, 40.698],
  ['Downtown Brooklyn', -73.984, 40.692],
  ['Fort Greene', -73.977, 40.691],
  ['Park Slope', -73.98, 40.67],
  ['Red Hook', -74.009, 40.676],
  ['Crown Heights', -73.946, 40.672],
  ['Hoboken', -74.032, 40.746],
  ['Weehawken', -74.018, 40.769],
  ['Jersey City', -74.047, 40.723],
  ['Union City', -74.031, 40.775],
  ['Harlem', -73.946, 40.81],
  ['East Harlem', -73.939, 40.794],
  ['Washington Heights', -73.939, 40.845],
  ['Inwood', -73.924, 40.868],
  ['Fordham', -73.896, 40.861],
  ['Flushing', -73.83, 40.764],
  ['Corona', -73.862, 40.746],
  ['Jackson Heights', -73.884, 40.755],
  ['Forest Hills', -73.846, 40.722],
  ['Jamaica', -73.795, 40.7],
  ['Ridgewood', -73.902, 40.699],
  ['Flatbush', -73.956, 40.64],
  ['Bay Ridge', -74.029, 40.625],
  ['Coney Island', -73.993, 40.578],
  ['Far Rockaway', -73.759, 40.598],
  ['Bensonhurst', -74.002, 40.605],
  ['Sunset Park', -74.004, 40.649],
].map(([s, x, y, type], i) => [s, ...project(x, y), type ?? (i < 11 ? 'borough' : 'hood')])

const stationLabels = [
  ['725', 'Times Sq–42 St', -1],
  ['723', 'Grand Central–42 St', 1],
  ['128', '34 St–Penn Station', -1],
  ['635', '14 St–Union Sq', 1],
  ['A24', '59 St–Columbus Circle', -1],
  ['L08', 'Bedford Av', 1],
  ['718', 'Queensboro Plaza', 1],
  ['A41', 'Jay St–MetroTech', 1],
  ['A32', 'W 4 St', -1],
  ['D17', '34 St–Herald Sq', 1],
  ['A38', 'Fulton St', -1],
  ['A15', '125 St', -1],
  ['G14', 'Jackson Hts', 1],
  ['726', 'Hudson Yards', -1],
  ['F11', 'Lexington Av', 1],
  ['G28', 'Nassau Av', 1],
  ['632', '33 St', 1],
]
const parks = [
  [
    [-73.9819, 40.7681],
    [-73.973, 40.7644],
    [-73.9496, 40.7968],
    [-73.9584, 40.8006],
  ],
  [
    [-73.973, 40.672],
    [-73.971, 40.671],
    [-73.962, 40.664],
    [-73.961, 40.655],
    [-73.968, 40.652],
    [-73.98, 40.66],
  ],
]
const streetStyle = ['#29303c', '#1e4038', '#0b1622', '#29323e', '#343e4b', '#424c59', '#4a5461']
const markerInk = '#0c121b'
function circle(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
}
function drawLabel(c, text, x, y, col) {
  c.strokeStyle = '#111925'
  c.lineWidth = 3
  c.strokeText(text, x, y)
  c.fillStyle = col
  c.fillText(text, x, y)
}
function tilesToPaths(tiles) {
  return tiles.map(([x, y, size, layers]) => [
    x,
    y,
    size,
    layers.map((lines, i) => {
      const path = new Path2D()
      for (const line of lines) {
        path.moveTo(line[0], line[1])
        for (let j = 2; j < line.length; j += 2) path.lineTo(line[j], line[j + 1])
        if (i < 3) path.closePath()
      }
      return path
    }),
  ])
}

let tiles
let loaded
export function loadCity() {
  if (!loaded)
    loaded = unzip('/city.gz').then((data) => {
      tiles = tilesToPaths(data)
      return unzip('/outer.gz').then((data) => {
        tiles = tiles.concat(tilesToPaths(data))
      })
    })
  return loaded
}
function makeRails(data) {
  const rails = {}
  for (const p of data.patterns) {
    const path = (rails[p.line] ??= new Path2D())
    path.moveTo(...p.path[0])
    for (const xy of p.path) path.lineTo(...xy)
  }
  return rails
}
function inFilter(filter, line) {
  return !filter || (filter.exact ? line === filter.line : family(line) === filter.line)
}

// At station scale the player has a position of their own. A train can
// depart while the same on-foot marker remains on the platform.
export function footPosition(run) {
  const w = run?.walker
  if (!w?.outside) return
  const [x, y, a] = point(run.p, run.d + run.spec.total * 0.5 - w.z)
  return [x - (Math.sin(a) * w.x) / 1.81, y + (Math.cos(a) * w.x) / 1.81, a + w.yaw]
}

export class MetroMap {
  constructor(el, data, events, viewport) {
    this.el = el
    this.ctx = el.getContext('2d')
    this.layer = document.createElement('canvas')
    this.data = data
    this.events = events
    this.rails = makeRails(data)
    if (data.survey) this.physical = new TrackMap(data.survey)
    this.stations = Object.entries(data.stops)
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.view = viewport
    this.touch = new Map()
    this.handlers = new AbortController()
    const on = (name, fn) => el.addEventListener(name, fn, { signal: this.handlers.signal, passive: false })
    on('wheel', (e) => {
      e.preventDefault()
      this.zoom(Math.exp(-clamp(e.deltaY, -200, 200) * 0.0024), e.offsetX, e.offsetY)
    })
    on('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      this.touch.set(e.pointerId, [e.offsetX, e.offsetY])
      this.drag = this.touch.size > 1
      el.style.cursor = 'grabbing'
    })
    const pinch = () => {
      const [a, b] = [...this.touch.values()]
      return Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    on('pointermove', (e) => {
      const x = e.offsetX,
        y = e.offsetY,
        prev = this.touch.get(e.pointerId)
      if (!prev) {
        const hit = this.hit(x, y)
        el.style.cursor = hit ? 'pointer' : 'grab'
        if (this.over !== hit?.item || this.overExit !== hit?.exit) {
          this.over = hit?.item
          this.overExit = hit?.exit
          this.dirty = true
        }
        return
      }
      const dx = x - prev[0],
        dy = y - prev[1]
      if (!this.drag && Math.hypot(dx, dy) < 4) return
      this.drag = true
      if (this.touch.size === 2) {
        const before = pinch()
        this.touch.set(e.pointerId, [x, y])
        const [a, b] = [...this.touch.values()]
        if (before) this.zoom(pinch() / before, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      } else {
        this.touch.set(e.pointerId, [x, y])
        this.pan(-dx / this.view.k, -dy / this.view.k)
      }
    })
    on('pointerup', (e) => {
      this.touch.delete(e.pointerId)
      el.style.cursor = 'grab'
      if (!this.drag) {
        const hit = this.hit(e.offsetX, e.offsetY)
        if (hit) this.events.pick(hit.item, hit.exit)
        else this.events.dismiss()
      }
    })
    on('pointercancel', (e) => this.touch.delete(e.pointerId))
    on('pointerleave', () => {
      this.over = null
      this.overExit = undefined
      this.dirty = true
    })
    this.resize = new ResizeObserver(() => {
      this.w = el.clientWidth
      this.h = el.clientHeight
      for (const c of [this.el, this.layer]) {
        c.width = this.w * this.dpr
        c.height = this.h * this.dpr
      }
      if (!this.view.k) this.home()
      if (this.pendingExit) this.locateExit(this.pendingExit)
      this.dirty = true
    })
    this.resize.observe(el)
    const tick = (ms) => {
      if (this.lastTiles !== tiles) {
        this.lastTiles = tiles
        this.dirty = true
      }
      if (this.w && this.opts) {
        if (this.follow && this.opts.train && ms - (this.lastFollow || 0) > 650) {
          const train = this.opts.train
          const [x, y] = footPosition(this.opts.simulation) ?? this.position(train)
          this.focus(x, y, this.view.k)
          this.lastFollow = ms
        }
        if (this.dirty || ms - (this.last || 0) > 150) {
          if (this.dirty) this.drawBase()
          this.drawTraffic()
          this.dirty = false
          this.last = ms
        }
      }
      this.frame = requestAnimationFrame(tick)
    }
    this.frame = requestAnimationFrame(tick)
    document.fonts.ready.then(() => (this.dirty = true))
  }
  destroy() {
    cancelAnimationFrame(this.frame)
    this.resize.disconnect()
    this.handlers.abort()
  }
  update(opts) {
    const prev = this.opts
    this.opts = opts
    if (prev?.exit !== opts.exit) {
      this.dirty = true
      if (opts.exit) this.locateExit(opts.exit)
      else this.pendingExit = null
    }
    if (
      prev?.train?.p !== opts.train?.p ||
      prev?.filter !== opts.filter ||
      prev?.layers !== opts.layers ||
      prev?.trains !== opts.trains
    )
      this.dirty = true
  }
  locateExit(exit) {
    if (!this.w) {
      this.pendingExit = exit
      return
    }
    this.pendingExit = null
    this.follow = false
    this.focus(exit[0], exit[1], Math.max(6.25, this.view.k || 0))
  }
  position(train, time = now()) {
    const run = this.opts.simulation
    return point(train.p, run && train === this.opts.train ? run.d : stateAt(train, time).d)
  }
  get space() {
    return this.w > 700 ? Math.min(376, this.w * 0.33) : 0
  }
  home() {
    this.follow = false
    if (this.w < 701) {
      this.focus(...project(-73.976, 40.753), 0.135)
    } else {
      this.focus(...project(-73.972, 40.7405), clamp(this.h / 5100, 0.12, 0.235))
    }
  }
  focus(x, y, k) {
    const next = k || Math.max(0.175, this.view.k)
    Object.assign(this.view, {
      x: x - (this.space * 0.46) / next,
      y: y + (this.w <= 700 && !this.opts?.simulation ? 118 / next : 0),
      k: next,
    })
    this.dirty = true
  }
  fit(p) {
    this.follow = false
    const xs = p.path.map((v) => v[0]),
      ys = p.path.map((v) => v[1])
    const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    this.focus(
      (a + b) / 2,
      (c + d) / 2,
      clamp(
        Math.min((this.w - this.space - 100) / (b - a), (this.h - (this.space ? 190 : 375)) / (d - c)),
        0.023,
        0.36,
      ),
    )
  }
  pan(dx, dy) {
    const v = this.view
    v.x = clamp(v.x + dx, -12300, 13800)
    v.y = clamp(v.y + dy, -8700, 17500)
    this.follow = false
    this.dirty = true
  }
  zoom(by, x = this.w / 2 + this.space * 0.46, y = this.h / 2) {
    const v = this.view,
      k = clamp(v.k * by, 0.023, this.physical ? 16 : 1.5)
    this.pan((x - this.w / 2) * (1 / v.k - 1 / k), (y - this.h / 2) * (1 / v.k - 1 / k))
    v.k = k
  }
  pos(x, y) {
    return [(x - this.view.x) * this.view.k + this.w / 2, (y - this.view.y) * this.view.k + this.h / 2]
  }
  hit(x, y) {
    let best,
      dist = Infinity
    for (const m of this.hits || []) {
      const d = Math.hypot(m.x - x, m.y - y)
      if (d < m.r && d < dist) {
        best = m
        dist = d
      }
    }
    return best
  }
  drawBase() {
    const {
      w,
      h,
      dpr,
      data,
      view: { k },
      opts: { train, filter, layers },
    } = this
    const c = this.layer.getContext('2d'),
      [dx, dy] = this.pos(0, 0)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = '#202833'
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(dx, dy)
    c.scale(k, k)
    const visible = (tiles || []).filter(
      ([x, y, s]) => x * k + dx <= w && y * k + dy <= h && (x + s) * k + dx >= 0 && (y + s) * k + dy >= 0,
    )
    for (let i = 0; i < 7; i++) {
      if ((i === 3 && k < 0.1) || (i >= 3 && !layers.streets)) continue
      c.fillStyle = c.strokeStyle = streetStyle[i]
      if (i === 1)
        for (const polygon of parks) {
          c.beginPath()
          for (const ll of polygon) c.lineTo(...project(...ll))
          c.fill()
        }
      for (const [x, y, size, paths] of visible) {
        c.save()
        c.beginPath()
        c.rect(x - 0.5 / k, y - 0.5 / k, size + 1 / k, size + 1 / k)
        c.clip()
        if (i < 3) c.fill(paths[i])
        else {
          c.lineWidth = Math.max(0.35, [0, 0, 0, 0.55, 0.94, 1.48, 2.05][i] * (0.42 + k * 3)) / k
          c.stroke(paths[i])
        }
        c.restore()
      }
    }
    c.lineJoin = c.lineCap = 'round'
    const detail = this.physical && layers.tracks !== false ? clamp((k - 0.82) / 1.43, 0, 1) : 0
    if (detail) this.physical.draw(c, k, detail, layers.stations)
    const width =
      clamp(3.5 + k * 5, 2.5, 7) * clamp(k * 10, 0.46, 1) * (1 - 0.79 * detail) + detail * k * 0.156
    const lines = Object.keys(this.rails).sort(
      (a, b) => Number(inFilter(filter, a)) - Number(inFilter(filter, b)),
    )
    for (const pass of [0, 1]) {
      for (const l of lines) {
        c.globalAlpha = (inFilter(filter, l) ? 1 : 0.16) * (1 - detail * (pass ? 0.52 : 0.92))
        c.strokeStyle = pass ? color(l) : '#0a111b'
        c.lineWidth = (width + (pass ? 0 : 2.3)) / k
        c.stroke(this.rails[l])
      }
    }
    c.globalAlpha = 1
    if (train) {
      const path = new Path2D()
      path.moveTo(...train.p.path[0])
      for (const xy of train.p.path) path.lineTo(...xy)
      c.strokeStyle = color(train.p.line)
      c.shadowBlur = 11 - detail * 7
      c.shadowColor = c.strokeStyle
      c.lineWidth = (width + 2 - detail) / k
      c.globalAlpha = 1 - detail * 0.27
      c.stroke(path)
    }
    c.restore()
    c.lineJoin = 'round'
    this.stationHits = []
    const used = detail > 0.31 && layers.stations ? this.physical.exits(this, c, k) : []
    const inside = (x, y) => x >= -15 && y >= -15 && x <= w + 15 && y <= h + 15
    const free = (x, y, r, t = 9) =>
      !used.some(([a, b, u, v]) => Math.abs(x - a) < r + u && Math.abs(y - b) < t + v)
    const selected = train?.p.stops ?? []
    const points = []
    for (const [id, [name, xx, yy]] of this.stations) {
      const [x, y] = this.pos(xx, yy)
      if (!inside(x, y) || (filter && ![...data.serves[id]].some((l) => inFilter(filter, l)))) continue
      const on = selected.includes(id)
      const large = data.serves[id].size >= 3
      if (!on && k < 0.076 && !large && !filter) continue
      points.push({ x, y, id, name, on, large })
      if (!layers.stations) continue
      if (!on && k < 0.15 && !free(x, y, 2, 2)) continue
      const r = (on ? 4.5 : large ? 3.9 : 2.85) * clamp(k * 10, 0.55, 1.25)
      circle(c, x, y, r, '#f3f6fb', on ? '#23142f' : '#0c1620', on ? 2 : 1.45)
      used.push([x, y, r + 1, r + 1])
      this.stationHits.push({ x, y, r: 10, item: id })
    }
    if (train) {
      const [x, y] = this.pos(...this.position(train))
      used.push([x, y, 23, 22])
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (layers.labels) {
      for (const [name, x0, y0, type] of labels) {
        const [x, y] = this.pos(x0, y0)
        if (!inside(x, y)) continue
        if ((type === 'hood' && k < 0.084) || (type === 'park' && k < 0.06)) continue
        const big = type === 'borough',
          plain = type === 'hood',
          water = typeof type === 'number'
        const size = big ? clamp(12 + k * 22, 12, 21) : plain ? clamp(9 + k * 13, 10.5, 14) : 13
        c.font = water
          ? 'italic 14px Georgia'
          : (big ? '730 ' : plain ? '650 ' : '550 ') + size + 'px Inter, sans-serif'
        c.letterSpacing = big ? '4px' : plain ? '1.65px' : '1.45px'
        const s = big || plain ? name.toUpperCase() : name
        const r = c.measureText(s).width / 2
        const options = water ? [0] : big ? [0, -26, 26, 50, -50, 75, -75] : [0, 15, -15, -30, 30]
        const off = options.find((o) => free(x, y + o, r, 7))
        if (off === undefined && !big) continue
        const cy = y + (off ?? 0)
        c.save()
        c.translate(x, cy)
        if (water) c.rotate((type * Math.PI) / 180)
        drawLabel(c, s, 0, 0, big ? '#8a96a8' : plain ? '#738092' : water ? '#506f8b' : '#71a591')
        c.restore()
        if (!water) used.push([x, cy, r + 5, 12])
      }
    }
    c.letterSpacing = '0px'
    c.font = '560 12px Inter, sans-serif'
    const stationName = (p, s, side) => {
      const { x, y } = p
      const r = c.measureText(s).width / 2
      for (const [ox, oy] of [
        [side * (r + 9), 0],
        [-side * (r + 9), 0],
        [0, -16],
        [0, 16],
      ]) {
        if (!free(x + ox, y + oy, r, 8)) continue
        drawLabel(c, s, x + ox, y + oy, '#c4cdd9')
        used.push([x + ox, y + oy, r + 4, 8])
        return
      }
    }
    if (layers.stations && layers.labels) {
      const named = new Set()
      if (k > 0.09)
        for (const [id, name, side] of stationLabels) {
          const p = points.find((v) => v.id === id)
          if (p) {
            stationName(p, name, side)
            named.add(id)
          }
        }
      for (const p of points) {
        if (!named.has(p.id) && (k > 0.29 || (p.on && k > 0.16) || (filter && k > 0.095)))
          stationName(p, p.name, 1)
      }
    }
    const meters = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((d) => (d * k) / 1.81 >= 44) || 5000
    this.events.scale(meters, (meters * k) / 1.81)
  }
  drawTraffic() {
    const {
      ctx: c,
      dpr,
      w,
      h,
      opts: { train, trains, layers, filter },
    } = this
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(this.layer, 0, 0)
    c.scale(dpr, dpr)
    const time = now()
    const used = []
    this.hits = []
    const coords = (t) => {
      const [xx, yy, a] = this.position(t, time)
      return [...this.pos(xx, yy), a]
    }
    const run = this.opts.simulation
    const feet = footPosition(run)
    const actor = feet ? [...this.pos(feet[0], feet[1]), feet[2]] : null
    if (this.physical && this.view.k > 1.03 && layers.tracks !== false) {
      if (layers.trains)
        for (const t of trains) {
          if (t.id === train?.id || !inFilter(filter, t.p.line)) continue
          const distance = stateAt(t, time).d
          const [x, y] = this.pos(...point(t.p, distance)),
            radius = this.view.k * 66
          if (x < -radius || x > w + radius || y < -radius || y > h + radius) continue
          drawConsist(this, c, t, distance, false)
        }
      if (train && !run?.away)
        drawConsist(this, c, train, this.opts.simulation?.d ?? stateAt(train, time).d, true)
    }
    const chosen = train && !run?.away && coords(train)
    if (actor) used.push(actor)
    if (chosen) used.push(chosen)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    if (layers.trains)
      for (const t of trains) {
        const l = t.p.line
        if (t.id === train?.id || !inFilter(filter, l)) continue
        const [x, y, a] = coords(t)
        if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue
        const space = filter ? 26 : clamp(55 - this.view.k * 48, 26, 54)
        if (chosen && Math.hypot(chosen[0] - x, chosen[1] - y) < 46) continue
        if (used.some(([u, v]) => (x - u) ** 2 + (y - v) ** 2 < space ** 2)) continue
        used.push([x, y])
        const r = clamp(8.8 + this.view.k * 7, 7.5, 12) + (this.over === t ? 2 : 0)
        c.save()
        c.translate(x, y)
        c.rotate(a)
        c.beginPath()
        c.moveTo(r - 4, -6)
        c.lineTo(r + 6, 0)
        c.lineTo(r - 4, 6)
        c.fillStyle = '#f7fafc'
        c.strokeStyle = markerInk
        c.lineWidth = 3
        c.stroke()
        c.fill()
        c.restore()
        circle(c, x, y, r + 1.6, markerInk)
        circle(c, x, y, r, color(l), '#f4f6fa', 1.45)
        c.fillStyle = ink(l)
        c.font = '800 ' + r * (l === 'SI' ? 1 : 1.27) + 'px Inter'
        c.fillText(bullet(l), x, y + 0.65)
        this.hits.push({ x, y, r: 15, item: t })
      }
    if (chosen && (!actor || Math.hypot(chosen[0] - actor[0], chosen[1] - actor[1]) > 34)) {
      const [x, y, a] = chosen
      const col = color(train.p.line)
      c.save()
      c.translate(x, y)
      if (this.opts.simulation) c.scale(0.748, 0.748)
      circle(c, 0, 0, 37, col + '29', col + '90')
      circle(c, 0, 0, 29, col + '50')
      c.shadowColor = col
      c.shadowBlur = 16
      c.save()
      c.rotate(a)
      c.fillStyle = 'white'
      c.beginPath()
      c.moveTo(16, -9)
      c.lineTo(31, 0)
      c.lineTo(16, 9)
      c.fill()
      c.restore()
      circle(c, 0, 0, 20.5, col, 'white', 3)
      c.shadowBlur = 0
      c.strokeStyle = ink(train.p.line)
      c.lineWidth = 1.9
      c.lineCap = 'round'
      c.beginPath()
      c.roundRect(-8, -10, 16, 17, 4)
      c.moveTo(-8, -1)
      c.lineTo(8, -1)
      c.moveTo(-5, 7)
      c.lineTo(-8, 10)
      c.moveTo(5, 7)
      c.lineTo(8, 10)
      c.stroke()
      for (const px of [-4, 4]) circle(c, px, 3, 1.2, c.strokeStyle)
      c.restore()
      this.hits.unshift({ x, y, r: 24, item: train })
    }
    if (actor) {
      const [x, y, angle] = actor
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      const rays = c.createRadialGradient(0, 0, 5, 0, 0, 35)
      rays.addColorStop(0, '#ffcf35b0')
      rays.addColorStop(1, '#ffe17800')
      c.fillStyle = rays
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, 35, -0.71, 0.71)
      c.closePath()
      c.fill()
      circle(c, 0, 0, 12, '#1118217f')
      circle(c, 0, 0, 7, '#ffcf35', '#fff', 2)
      c.restore()
      this.hits.unshift({ x, y, r: 12, item: run.p.stops[run.stationIndex], description: 'You are here' })
    }
    this.hits.push(...this.stationHits)
    const hover =
      this.hits.find((h) => h.item === this.over && h.exit === this.overExit) ??
      (this.opts.exit && this.stationHits.find((h) => h.exit === this.opts.exit))
    if (hover) {
      const s =
        typeof hover.item === 'string'
          ? (hover.description ?? this.data.stops[hover.item][0])
          : bullet(hover.item.p.line) + '  →  ' + hover.item.p.dest
      c.font = '600 13px Inter'
      const width = Math.min(w - 14, c.measureText(s).width + 24),
        x = clamp(hover.x, width / 2 + 6, w - width / 2 - 6),
        y = hover.y < 60 ? hover.y + 40 : hover.y - 40
      c.beginPath()
      c.roundRect(x - width / 2, y - 16, width, 32, 8)
      c.fillStyle = '#080d13'
      c.fill()
      c.fillStyle = 'white'
      c.fillText(s, x, y + 1, width - 24)
    }
  }
}
