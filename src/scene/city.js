import { ShapeUtils, Vector2 } from 'three'
import { point } from '../network'
import { dressStreets } from './streets'
import { landscape } from './horizon'

// Building footprints are stored in the same projection as track geometry.
// Unlike track fixtures, buildings must stay straight around a bend. Group 8
// therefore uses projected world coordinates directly in the vertex shader.
function decode(poly) {
  if (poly.outline) return poly.outline
  const points = []
  let x = 0,
    y = 0,
    area = 0
  for (let i = 2; i < poly.length; i += 2) {
    const a = x + poly[i],
      b = y + poly[i + 1]
    area += x * b - a * y
    x = a
    y = b
    points.push(new Vector2(x * 0.181, y * 0.181))
  }
  if (area > 0) points.reverse()
  const roof = ShapeUtils.triangulateShape(points, [])
  const center = points.reduce((a, p) => a.add(p), new Vector2()).multiplyScalar(1 / points.length)
  return (poly.outline = { points, roof, center })
}

export function buildBlocks(b, origin, ground) {
  const { view } = b
  const tiles = view.data.corridors
  if (!tiles) return
  const [x, y] = point(view.sim.p, origin + view.offset)
  const mx = Math.floor(x / 128),
    my = Math.floor(y / 128)
  const limit = view.low ? 191 : 337
  b.group = 8
  b.side = 1
  b.z = 0
  landscape(b, tiles, x, y, ground)
  dressStreets(b, tiles.streets, x, y, ground)
  const tones = [0xe5d7ca, 0xf9eae1, 0xd2d8dc, 0xc5b49d, 0xefe3d6, 0xffffff]
  for (let tx = mx - 2; tx <= mx + 2; tx++)
    for (let ty = my - 2; ty <= my + 2; ty++) {
      const polygons = tiles[tx + ',' + ty]
      if (!polygons) continue
      for (const row of polygons) {
        const [height, skin] = row
        const { points, roof, center } = decode(row)
        const d = Math.hypot(x * 1.81 - center.x, y * 1.81 - center.y)
        if (d > limit + Math.min(height * 0.82, 135)) continue
        const close = d < (view.low ? 72 : 141)
        const color = tones[Math.abs(Math.floor(center.y * 0.99)) % tones.length]
        const h = ground + height
        for (let j = 0; j < points.length; j++) {
          const p = points[j],
            q = points[(j + 1) % points.length]
          const w = p.distanceTo(q)
          if (w < 0.07) continue
          const px = (q.x + p.x) * 0.5,
            pz = (q.y + p.y) * 0.5
          const angle = Math.atan2(p.y - q.y, q.x - p.x)
          if (!close && (x * 1.81 - px) * (p.y - q.y) + (y * 1.81 - pz) * (q.x - p.x) < -sizeMargin(w))
            continue
          b.add(
            'plane',
            px,
            ground + height * 0.5,
            pz,
            w + 0.02,
            height + 0.08,
            1,
            color,
            0.055,
            0.012,
            'block' + skin,
            0,
            angle,
          )
          if (close && height > 4.4 && w > 2.2) {
            b.box(px, h - 0.13, pz, w + 0.174, 0.39, 0.27, 0x807770, 0.13, 0, '', 0, angle)
            if (w > 7 && height > 10 && skin !== 2) {
              b.box(px, h - 0.77, pz, w + 0.107, 0.095, 0.22, 0xb7aa94, 0.11, 0, '', 0, angle)
              if (d < 64) b.box(px, ground + 3.47, pz, w + 0.07, 0.26, 0.68, 0x343c41, 0.21, 0, '', 0, angle)
            }
          }
        }
        if (d < 168 || height < 15) {
          for (const [a, c, e] of roof) b.roof(points[a], points[c], points[e], h, 0x535051)
          if (height > 7 && d < 112 && points.length >= 4) {
            b.box(center.x, h + 0.41, center.y, 2.38, 0.917, 1.599, 0x989b94, 0.38)
            b.box(center.x, h + 0.92, center.y, 2.52, 0.08, 1.711, 0xbebcb7, 0.4)
            if (height > 18 && Math.abs(Math.floor(center.x)) % 4 === 1) {
              // The timber tank and service supports of a rooftop water tower.
              for (const sx of [-1, 1])
                for (const sz of [-1, 1])
                  b.pole(center.x + sx * 0.97, h + 1.16, center.y + sz * 0.97, 0.132, 2.32, 0x514e45, 0.29)
              b.pole(center.x, h + 3.94, center.y, 3.42, 3.41, 0x845533, 0.115)
              for (let j = 0; j < 6; j++)
                b.pole(center.x, h + 2.46 + j * 0.57, center.y, 3.46, 0.061, 0x342926, 0.53)
              b.pole(center.x, h + 5.69, center.y, 3.815, 0.13, 0x51433a, 0.3)
            }
          }
        }
      }
    }
}
const sizeMargin = (w) => 0.015 * w

export const groundLevel = (kind) =>
  kind === 'Open Cut' ? 4.75 : kind === 'At Grade' ? -0.54 : kind === 'Embankment' ? -4.7 : -8.55
