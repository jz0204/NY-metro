// Pack tangent slopes, wear and micro-occlusion from CC0 Poly Haven scans.
// The first two channels are remapped around neutral grey before compression
// so subtle steel tooling marks survive WebP's chroma quantisation.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const folder = '.cache/materials'
mkdirSync(folder, { recursive: true })
const sources = [
  [
    'steel',
    'blue_metal_plate',
    768,
    7,
    0.285,
    0.994,
    'f14c0f01832f8b18c39f07e4b5d6f749',
    '7314bc335cd9bcc8a18841ad15e10985',
  ],
  [
    'slab',
    'concrete_floor_worn_001',
    768,
    9,
    0.541,
    0.956,
    '9de6626758f8793b71182b892c110827',
    '8174fe8a5c982edef079c3c3775e5377',
  ],
  [
    'casing',
    'concrete_layers',
    768,
    2.5,
    0.93,
    0.944,
    '8f4dc6003b73c1f44806a686cb560a09',
    '86c95574382d38b8e1779d8eced23f92',
  ],
  [
    'rock',
    'gravel_floor',
    640,
    1.54,
    0.506,
    0.824,
    '2377939c71250cf32f8b842bc4f3fe82',
    'c84786c681869232bb832910f28e0630',
  ],
]
for (const [name, mat, size, scale, rough, ao, nHash, aHash] of sources) {
  const dims = size + 'x' + size
  const load = (kind, digest) => {
    const path = folder + '/' + mat + '-' + kind + '.jpg'
    if (!existsSync(path)) {
      const url =
        'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/' + mat + '/' + mat + '_' + kind + '_1k.jpg'
      execFileSync('curl', ['-fsSL', '--retry', '2', url, '-o', path])
    }
    if (createHash('md5').update(readFileSync(path)).digest('hex') !== digest)
      throw Error('Different input ' + path)
    return execFileSync('convert', [path, '-resize', dims, '-depth', '8', 'rgb:-'], { maxBuffer: 5e6 })
  }
  const slopes = load('nor_gl', nHash),
    arm = load('arm', aHash)
  const out = Buffer.alloc(size * size * 3)
  function pack(v) {
    return Math.max(0, Math.min(255, Math.round(v + 127.5)))
  }
  for (let i = 0; i < out.length; i += 3) {
    out[i] = pack(scale * (slopes[i] - 127.5))
    out[i + 1] = pack(scale * (slopes[i + 1] - 127.5))
    out[i + 2] = pack(2.44 * (arm[i] - 255 * ao) - 2.71 * (arm[i + 1] - 255 * rough))
  }
  const file = 'public/img/relief-' + name + '.webp'
  execFileSync(
    'convert',
    ['-size', dims, '-depth', '8', 'rgb:-', '-quality', '92', '-define', 'webp:method=6', file],
    { input: out },
  )
  console.log(file, readFileSync(file).length)
}

// Lengthwise oak grain for the platform slats. Keep the length and
// width independent to preserve the scale across the separate boards.
const oak = folder + '/wood_table_worn.jpg'
if (!existsSync(oak)) {
  execFileSync('curl', [
    '-fsSL',
    '--retry',
    '2',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_table_worn/wood_table_worn_diff_1k.jpg',
    '-o',
    oak,
  ])
}
if (
  createHash('sha256').update(readFileSync(oak)).digest('hex') !==
  '092ab3465a6a24b24d092ea86865f332c3bd239b8eb2fd664b70357082031a3f'
)
  throw Error('Different input ' + oak)
const board = 'public/img/oak.webp'
execFileSync('convert', [
  oak,
  '-resize',
  '768x576!',
  '-evaluate',
  'multiply',
  '1.44',
  '-quality',
  '91',
  '-define',
  'webp:method=6',
  board,
])
console.log(board, readFileSync(board).length)
