import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { poses, maxCars } from '../src/scene/articulation.js'
import { prepareInstances, InstanceVisibility } from '../src/scene/visibility.js'

function example(group, points, spec) {
  const shape = new T.BoxGeometry()
  const props = new T.InstancedBufferAttribute(new Float32Array(points.length * 4), 4)
  shape.setAttribute('surface', props)
  const mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial(), points.length)
  const scene = new T.Scene()
  mesh.frustumCulled = false
  scene.add(mesh)
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i]
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z))
    mesh.setColorAt(i, new T.Color(i / 8, 1, 0))
    props.setXYZW(i, i, 0, group, 0)
  }
  const frames = poses()
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 200)
  const uniforms = {
    carriage: { value: frames },
    track: { value: { image: { data: new Float32Array(1200) } } },
    mirrorSide: { value: 0 },
    visitors: { value: [new T.Vector4(0, 4, -1, 0)] },
  }
  const view = { scene, uniforms, sim: { spec, walker: { car: 0 } } }
  const visibility = new InstanceVisibility()
  function draw() {
    visibility.select(view, camera, 720)
    const indices = []
    for (let i = 0; i < mesh.count; i++) {
      const source = props.getX(i)
      const p = new T.Vector3().fromArray(mesh.instanceMatrix.array, 16 * i + 12)
      assert.deepEqual(p.toArray(), points[source])
      assert.equal(mesh.instanceColor.getX(i), source / 8)
      indices.push(source)
    }
    return indices
  }
  prepareInstances(mesh, { view, equipment: spec }, 'box')
  return { camera, draw, uniforms, frames }
}
test('Passes compact matching colors, transforms and surface data, then restore hidden instances', () => {
  const { camera, draw } = example(8, [
    [0, 0, 9],
    [0, 0, -8],
    [1, 0, -4],
    [0, 0, 4],
    [-2, 0, 5],
    [0, 1, -32],
  ])
  assert.deepEqual(draw(), [1, 2, 5])
  camera.rotation.y = Math.PI
  assert.deepEqual(draw(), [0, 3, 4])
  camera.position.set(0, 0, 34)
  assert.deepEqual(draw(), [])
  camera.rotation.y = 0
  assert.deepEqual(draw(), [0, 1, 2, 3, 4, 5])
  camera.position.z = 0
  assert.deepEqual(draw(), [1, 2, 5])
})
test('An articulated train and its interior reflections use different coordinate frames', () => {
  const { camera, draw, frames, uniforms } = example(
    3,
    [
      [0, 0, 1],
      [0, 0, 4],
      [0, 0, 9],
      [0, 0, 11],
      [0, 0, 15],
      [0, 0, 19],
    ],
    { length: 10, cars: 2 },
  )
  frames.set([0, -5, 1, 0, 6, 0, 0, -1])
  assert.deepEqual(draw(), [0, 1, 2])
  camera.position.set(0, 0, 6)
  uniforms.mirrorSide.value = 1
  assert.deepEqual(draw(), [0, 1])
  uniforms.mirrorSide.value = 0
  assert.deepEqual(draw(), [0, 1, 2, 3])
})
test('Passing trains reverse their local coordinates on the correct nearby track', () => {
  const { draw, frames, uniforms, camera } = example(
    5,
    [
      [0, 0, 1],
      [0, 0, 2],
      [0, 0, 3],
      [0, 0, 7],
      [0, 0, 8],
      [0, 0, 9],
    ],
    { length: 10, cars: 1 },
  )
  frames.set([0, 0, 1, 0], maxCars * 4)
  camera.position.x = 4
  assert.deepEqual(draw(), [3, 4, 5])
  uniforms.visitors.value[0].z = 1
  assert.deepEqual(draw(), [0, 1, 2])
  uniforms.visitors.value[0].y = 14
  assert.deepEqual(draw(), [])
})
