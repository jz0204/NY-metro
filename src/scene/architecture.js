// Approximate swatches for the Squire Vickers IND wayfinding scheme. The
// hue and number of rows change at express stops. A zero denotes a station
// with this color on its name tablet only, without a horizontal stripe.
const ind = new Map()
function band(ids, main, edge = 0x171d23, rows = 2) {
  for (const id of ids.split(' ')) ind.set(id, { main, edge, rows })
}
band('F02', 0xb72f36)
band('F03', 0xc32c26, undefined, 3)
band('F09', 0xb12b2c, 0x42282a)
band('F12', 0xc2353f, 0x882f32)
band('D15 D16', 0xc63331, 0x492b26, 3)
band('A28 A09', 0x8b343f)
band('A02', 0x8b2933, 0xb6b4ad)
band('D07', 0x8a2c3e, undefined, 3)
band('D06', 0x8a2c3e)
band('A48', 0xb44032, 0x5f2522, 3)
band('A49 A50', 0xb44032, 0x5f2522)
band('F27', 0x833744, 0x602326)
band('F04', 0xf0bd44)
band('F05', 0xe7bf5c)
band('F06', 0xeec95c, undefined, 3)
band('A31', 0xb68c34, 0x814932)
band('A12 D08 D12 D13', 0xe9a42b)
band('D17', 0xf6b225, 0xb27c21, 3)
band('D11', 0xb89535)
band('D09 D10', 0xcf772d)
band('D14 F25', 0xe8952e, 0x633820, 3)
band('F26', 0xe8952e, 0x633820)
band('A46', 0xe6b844, 0x74401e, 3)
band('A47', 0xe6b844, 0x74401e)
band('F07', 0x88af78)
band('G08', 0x4b996e, undefined, 3)
band('D18 D19', 0x69a972, 0x225e3c)
band('A32 D20', 0x538444, 0x325d43)
band('A15', 0x26745d)
band('D03', 0x59904d, 0x335535, 3)
band('D01', 0x6e9c60, 0x416642)
band('G22 G24 G26 G28', 0x335849)
band('G29 G30', 0x569771)
band('G31 G32 G33 G34 G35 G36 A42 A43 A44 A45', 0x8ebc83, 0x377045)
band('A57', 0x175442, 0xa3c7b0)
band('F20', 0x215243, 0x78b686)
band('F21', 0x668e44, 0x25543e)
band('G09 G10', 0x679bbd)
band('G11', 0x3484a8)
band('G12 G13', 0x375780)
band('G14', 0x4a5687)
band('A24', 0x3c5199)
band('A21', 0x1c3458, undefined, 1)
band('D04', 0x344898, 0x2a3760, 3)
band('A33 A41', 0x324881, 0x233660)
band('A34 D21', 0x294997, undefined, 3)
band('F18', 0x90b3cd, 0x647bb0, 1)
band('A51', 0x3c467e, 0x26345d, 3)
band('A52 A53 A54', 0x587dbb, 0x273970)
band('F01', 0x58408c)
band('G15 G16', 0x9c7296)
band('G18 G19 G20', 0x573d6a)
band('G21', 0x34253e, undefined, 3)
band('F24', 0x67447f)
band('A27', 0x985786)
band('A36', 0x594a94)
band('E01', 0x533659, undefined, 3)
band('A38 A40', 0x755492, 0x45334d)
band('A55', 0xb295bf, 0x614671, 3)
band('F14', 0x866297, 0x49355a, 3)
band('F15', 0x8885b0, 0x513952)
band('F16', 0x8885b0, undefined, 3)
band('D05', 0x663a66, 0x422942, 3)
band('A03 A05 A06', 0x7c3343, undefined, 0)
band('A10 A11', 0xdf973e, undefined, 0)
band('A14', 0x33685f, undefined, 0)
band('A16 A17 A18 A19 A20 A22', 0x20354e, undefined, 0)
band('A25', 0x915584, undefined, 0)
band('A30', 0xe9a428, undefined, 0)
band('A07 F11', 0x555858, undefined, 0)
band('D22', 0x2d64a7)
band('B10 B06', 0xdcdad6, 0x848984)
band('B08 G07', 0xc95727, 0x602e24)
band('B04', 0xa4513c, 0x542e2b)
band('G06', 0x8a908f, 0x303839)
band('G05', 0xbaa47f, 0x85613e)

// Rise of the representative vaulted cross-section above the spring line.
// Island platforms have a suspended lighting spine instead of wall columns.
const vaults = {
  723: 3.87,
  724: 3.79,
  725: 3.74,
  726: 4.91,
  111: 5.66,
  112: 5.24,
  110: 3.34,
  Q03: 5.04,
  Q04: 4.83,
  Q05: 3.62,
  B04: 2.79,
  B06: 3.52,
  B08: 2.81,
  A05: 4.63,
  A06: 4.9,
  142: 2.61,
}
const modern = new Set('726 142 Q03 Q04 Q05 B04 B06 B08 901 902'.split(' '))
const palettes = [
  [0x23614f, 0x1c453d, 0x937749],
  [0x265680, 0x204769, 0x987751],
  [0x7b3032, 0x723439, 0xb08851],
  [0x584b38, 0x784c35, 0xc4a262],
  [0x374654, 0x1d3c57, 0x6d8083],
  [0x34604c, 0x374441, 0x846d39],
]
const keyColors = {
  723: [0x474d52, 0x505e6b, 0x8c8985],
  724: [0x355765, 0x31566b, 0xd99859],
  725: [0x505856, 0x824846, 0xd7c275],
  726: [0x878587, 0x535f63, 0xb6bba9],
  111: [0x365542, 0x3e684f, 0xcfab67],
  112: [0x395c4f, 0x59725b, 0xc7a665],
  631: [0x24543e, 0x274a4d, 0xa28146],
  127: [0x26624f, 0x844347, 0xcf9c4c],
  640: [0x285c46, 0x405462, 0x9a774b],
  R16: [0x31605b, 0x385971, 0xd3973f],
}
const cache = new WeakMap()
export function stationStyle(data, id) {
  if (!cache.has(data)) cache.set(data, new Map())
  const known = cache.get(data)
  if (known.has(id)) return known.get(id)
  const [division, line] = data.stationInfo?.[id] ?? []
  const [year, level] = data.survey?.stations?.[id] ?? []
  const hash = [...id].reduce((n, c) => n * 5 + c.charCodeAt(0), 0)
  const [steel, primary, accent] = keyColors[id] ?? palettes[hash % palettes.length]
  const scheme = ind.get(id)
  const classic = division === 'IND' && (!year || year <= 1956) && scheme
  const contemporary = modern.has(id)
  const style = {
    id,
    division,
    line,
    level,
    year,
    steel: classic ? (hash % 4 === 2 ? 0x35444c : scheme.main) : contemporary ? 0x6c747a : steel,
    main: scheme?.main ?? primary,
    edge: scheme?.edge ?? accent,
    rows: scheme?.rows ?? 2,
    classic: !!classic,
    ceramic: !!year && year <= 1919 && !modern.has(id),
    contemporary,
    vault: vaults[id] ?? 0,
    tablet: !contemporary,
    hash,
  }
  known.set(id, style)
  return style
}

export const openSpan = (id) => !!vaults[id]

const css = (color) => '#' + color.toString(16).padStart(6, '0')
export function wallFinish(b, style, i, x) {
  const { contemporary, classic, ceramic, main, edge, rows } = style
  if (contemporary) {
    // Long porcelain panels, movement joints and a continuous wall wash.
    const tone = style.id === '726' ? 0xe5dfd4 : 0xd7d5cc
    for (let j = 0; j < 4; j++) {
      b.box(x, 0.668 + j * 1.22, 0, 0.248, 1.207, 4.028, tone, 0.118)
      b.box(x, 0.064 + j * 1.22, 0, 0.245, 0.023, 4.05, 0x485055, 0.213)
    }
    for (const z of [-1.99, 0]) b.box(x, 2.53, z, 0.258, 4.95, 0.019, 0x666b70, 0.23)
    b.box(x, 1.16, 0, 0.282, 0.26, 4.03, 0x4c5357, 0.25)
    b.box(x, 4.423, 0, 0.363, 0.195, 4.04, 0x91908d, 0.42)
    b.box(x, 4.348, 0, 0.39, 0.054, 4.03, 0xffedcb, 0.1, 1.23)
    return
  }
  b.box(x, 2.31, 0, 0.24, 5.21, 4.057, 0xfaf8f1, 0.224, 0, 'mat1')
  b.box(x, 1.186, 0, 0.287, 0.274, 4.03, 0x49413d, 0.116)
  b.box(x, 1.353, 0, 0.3, 0.056, 4.03, 0x787169, 0.284)
  if (rows === 0) return
  const height = classic ? 0.15 * rows + 0.11 : ceramic ? 0.325 : 0.26
  const top = classic ? 3.63 : ceramic ? 3.785 : 3.57
  const texture = b.view.paint(
    'tileBand' + main + '_' + edge + '_' + rows + ceramic,
    1536,
    Math.round(384 * height),
    (c, w, h) => {
      c.fillStyle = css(main)
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#130e0b4d'
      c.lineWidth = 1.35
      for (let col = 0; col < 32; col++) {
        for (let row = 0; row < rows; row++) {
          const tile = h / rows,
            a = (col * w) / 32,
            y = row * tile
          const v = 0.5 + 0.5 * Math.sin(col * 161.6 + row * 72.2)
          c.fillStyle = v > 0.53 ? 'rgba(255,249,225,' + 0.14 * v + ')' : 'rgba(31,24,16,' + 0.2 * v + ')'
          c.fillRect(a, y, w / 32, tile)
          c.strokeRect(a, y, w / 32, tile)
        }
      }
      for (const pos of [0, h - 10]) {
        c.fillStyle = css(edge)
        c.fillRect(0, pos, w, 10)
      }
      if (!ceramic) return
      for (let k = 0; k < 16; k++) {
        c.save()
        c.translate(48 + k * 96, h / 2)
        c.rotate(Math.PI / 4)
        for (const [size, col] of [
          [53, 0xead7b4],
          [44, edge],
          [29, main],
          [16, 0xead7b4],
        ]) {
          c.fillStyle = css(col)
          c.fillRect(-size / 2, -size / 2, size, size)
        }
        c.restore()
      }
      c.fillStyle = '#22150945'
      for (let v = 0; v < h; v += 8) c.fillRect(0, v, w, 1)
      for (let u = 0; u < w; u += 8) c.fillRect(u, 0, 1, h)
    },
  )
  b.box(x, top, 0, 0.289, height, 4.035, 0xffffff, 0.132, 0.041, texture)
  if (!classic) {
    b.box(x, top - height / 2 - 0.085, 0, 0.28, 0.043, 4.034, main, 0.15)
    b.box(x, top + height / 2 + 0.037, 0, 0.32, 0.079, 4.033, edge, 0.2)
    if (ceramic) {
      b.box(x, 4.32, 0, 0.388, 0.17, 4.039, 0xa58664, 0.19)
      b.box(x, 4.18, 0, 0.312, 0.125, 4.04, 0xd1b487, 0.17)
      b.box(x, 4.08, 0, 0.335, 0.064, 4.03, 0x5e4b40, 0.2)
    }
  }
}

// An elliptical shell, springing above the walls. Transverse diaphragms
// support the suspended mezzanines. All spans end at an actual boundary.
export function barrel(b, style, i, loc, far, outer, hall, zone, near) {
  if (!style.vault || zone) return false
  const rise = style.vault,
    width = outer - far,
    mid = (far + outer) / 2
  const spring = 4.78,
    y = spring + rise / 2
  const modern = style.contemporary
  b.add('vault', mid, y, 0, width, rise, 4.055, modern ? 0xe2dfdb : 0xcecdc9, 0.12, 0, modern ? '' : 'mat0')
  if (!modern || i % 2 === 0)
    b.add('rib', mid, y - 0.017, 0, width, rise, modern ? 0.065 : 0.196, modern ? 0xa3a3a1 : 0x888a86, 0.196)
  const { platform: pl, z } = loc
  for (const dir of [-1, 1]) {
    const at = z + dir * 4
    if (at < -pl.pad || at > pl.rear || (at > hall.start && at < hall.back)) {
      b.add('tympanum', mid, y, dir * 1.964, width, rise, 0.147, 0x8b8b88, 0.09, 0, 'mat0')
      b.box(mid, spring, dir * 1.88, width, 0.29, 0.225, 0x595d5d, 0.24)
    }
  }
  const height = (x) => spring + rise * Math.sqrt(Math.max(0, 1 - (((x - mid) * 2) / width) ** 2))
  const spine = (x, h) => {
    b.box(x, h + 0.085, 0, 0.117, 0.21, 4.026, 0x4c5557, 0.6)
    if (i % 2 === 0 || near) {
      const length = height(x) - h
      b.pole(x, h + length / 2, 0, 0.042, length, 0x757a7b, 0.68)
      b.box(x, h + 0.255, 0, 0.17, 0.127, 0.089, 0xa9a59c, 0.48)
    }
  }
  spine(pl.edge + 0.73, 4.31)
  if (pl.width > 4.4) spine(pl.edge + pl.width - 0.81, 4.295)
  for (const t of [far + 1.05, outer - 1.13]) {
    b.box(t, 4.68, 0, 0.123, 0.32, 4.055, 0x4d4d49, 0.25)
    const length = height(t) - 4.76
    b.pole(t, 4.72 + length / 2, 0, 0.034, length + 0.08, 0x575957, 0.52)
  }
  // Uplighting, cable trays and ceiling seams follow the crown of the vault.
  const platformMid = pl.edge + pl.width * 0.5
  for (const sign of [-1, 1]) {
    const a = (modern ? 0.205 : 0.316) * Math.PI * sign
    const x = mid + Math.sin(a) * width * 0.5
    const h = spring + Math.cos(a) * rise
    b.box(x, h - 0.14, 0, 0.132, 0.142, 4.046, 0x6d7477, 0.54, 0, '', 0, 0, -a)
    b.box(x, h - 0.234, 0, 0.089, 0.058, 3.88, 0xfff3e4, 0.08, 0.96, '', 0, 0, -a)
    if (modern && near) {
      for (let j = 1; j < 8; j++) {
        const angle = (sign * j * Math.PI) / 18,
          dx = mid + Math.sin(angle) * width * 0.5
        b.box(dx, height(dx) - 0.022, 0, 0.025, 0.043, 4.055, 0x5a615f, 0.35, 0, '', 0, 0, -angle)
      }
    }
  }
  if (style.id === '723' || modern) {
    b.box(platformMid, 5.58, 0, 0.23, 0.12, 4.043, 0x7b8589, 0.72)
    const h = height(platformMid)
    if (h > 5.62) b.pole(platformMid, (h + 5.58) / 2, 0, 0.046, h - 5.58, 0x5d6361, 0.46)
    const span = Math.min(2.21, pl.width * 0.34)
    for (const sign of [-1, 1]) {
      const x = platformMid + (sign * span) / 2
      const tilt = sign * 0.244
      b.box(x, 5.58 + span * 0.121, 0, span * 1.045, 0.092, 0.121, 0x999d9b, 0.68, 0, '', 0, 0, tilt)
      b.box(x, 5.524 + span * 0.121, 0, span * 1.029, 0.04, 0.089, 0xfffcef, 0.09, 1.35, '', 0, 0, tilt)
    }
  }
  return true
}
