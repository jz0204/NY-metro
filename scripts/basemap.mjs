// Cut a local, low-overhead basemap out of the OpenFreeMap vector tiles.
// OpenStreetMap contributors, ODbL. See public/map-data.md.
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { gzipSync } from 'node:zlib'
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const fetchBuffer = (url) => execFileSync('curl', ['-fsSL', '--retry', '3', url], { maxBuffer: 20_000_000 })
const template = JSON.parse(fetchBuffer('https://tiles.openfreemap.org/planet')).tiles[0]
mkdirSync('.cache', { recursive: true })
const tiles = []
const extent = 4096
for (let x = 1201; x <= 1210; x++)
  for (let y = 1535; y <= 1545; y++) {
    const detail = x >= 1205 && x <= 1207 && y >= 1538 && y <= 1540
    const n = detail ? 2 : 1
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const url = template
          .replace('{z}', detail ? 13 : 12)
          .replace('{x}', x * n + i)
          .replace('{y}', y * n + j)
        const path = '.cache/' + url.split('/').slice(-4).join('-')
        if (!existsSync(path)) writeFileSync(path, fetchBuffer(url))
        const { layers } = new VectorTile(new PbfReader(readFileSync(path)))
        const dx = (x - 1206 + i / n) * extent,
          dy = (y - 1539 + j / n) * extent
        const paths = Array.from({ length: 7 }, () => [])
        for (const key of ['water', 'landcover', 'landuse', 'transportation']) {
          const layer = layers[key]
          if (!layer) continue
          for (let p = 0; p < layer.length; p++) {
            const feature = layer.feature(p),
              { class: c, brunnel } = feature.properties
            let group
            if (key === 'water') group = 2
            else if (key === 'landcover' || ['cemetery', 'pitch', 'zoo'].includes(c)) group = 1
            else if (
              key === 'landuse' &&
              ['industrial', 'railway', 'stadium', 'university', 'hospital'].includes(c)
            )
              group = 0
            else if (key === 'transportation' && brunnel !== 'tunnel' && feature.type === 2) {
              if (c === 'minor') group = 4
              else if (['tertiary', 'secondary', 'primary'].includes(c)) group = 5
              else if (['trunk', 'motorway'].includes(c)) group = 6
              else if (['rail', 'service', 'path', 'track'].includes(c)) group = 3
            }
            if (group == null) continue
            for (const ring of feature.loadGeometry()) {
              if (ring.length < 2) continue
              const path = []
              for (const point of ring) {
                path.push(dx + Math.round(point.x / n), dy + Math.round(point.y / n))
              }
              paths[group].push(path)
            }
          }
        }
        tiles.push([dx, dy, extent / n, paths])
      }
  }
const center = ([x, y]) => x >= -4096 && x <= 6144 && y >= -4096 && y <= 6144
writeFileSync('public/city.gz', gzipSync(JSON.stringify(tiles.filter(center)), { level: 9 }))
writeFileSync('public/outer.gz', gzipSync(JSON.stringify(tiles.filter((t) => !center(t))), { level: 9 }))
console.log(tiles.length, 'tiles from', template)
