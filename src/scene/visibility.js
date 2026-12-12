import { DynamicDrawUsage, Frustum, Matrix4 } from 'three'
import { maxCars, project } from './articulation.js'

// Each draw call can span a full train or several city blocks. A single
// bounding box per material therefore never rejects the rivets behind the
// driver, or the buildings on the other side of a mirror. Keep a compact
// stream of instances per view, leaving the immutable originals intact.
export function prepareInstances(mesh, batch, shape) {
  const { instanceMatrix, instanceColor, geometry, count } = mesh
  const surface = geometry.attributes.surface
  if (count < 6) return
  const m = instanceMatrix.array
  const props = surface.array
  const track = batch.view.uniforms.track.value.image.data
  const n =
    shape === 'triangle'
      ? 1
      : shape === 'canopy' || shape === 'sapling'
        ? 0.9
        : shape === 'seal'
          ? 0.64
          : 0.55
  const order = new Int32Array(count)
  const bounds = new Float32Array(count * 6)
  const spec = batch.equipment
  const slot = spec ? Math.max(0, props[2] - 4) : 0
  const t = [0, 0, 0, 0]
  for (let j = 0; j < count; j++) {
    const k = j * 16,
      p = j * 6
    const x = m[k + 12],
      z = m[k + 14]
    const sx = m[k] ** 2 + m[k + 1] ** 2 + m[k + 2] ** 2
    const sy = m[k + 4] ** 2 + m[k + 5] ** 2 + m[k + 6] ** 2
    const sz = m[k + 8] ** 2 + m[k + 9] ** 2 + m[k + 10] ** 2
    let r = n * Math.sqrt(sx + sy + sz)
    if (spec) {
      const car = Math.max(0, Math.min(spec.cars - 1, Math.floor(z / spec.length)))
      bounds[p + 4] = (car + slot * maxCars) * 4
      bounds[p + 5] = z - (car + 0.5) * spec.length
      r += Math.min(0.75, Math.abs(props[j * 4 + 3]))
    }
    const aligned = !spec && props[j * 4 + 2] < 2.5
    if (aligned) {
      project(track, x, z, t)
      // Allow for the changing normal across a curved panel.
      r += 0.03 + Math.min(0.47, Math.abs(x) * 0.02) * Math.sqrt(sz)
    }
    bounds[p] = aligned ? t[0] : x
    bounds[p + 1] = m[k + 13]
    bounds[p + 2] = aligned ? t[1] : z
    bounds[p + 3] = r
    order[j] = j
  }
  const records = [instanceMatrix, instanceColor, surface].map((attribute) => {
    attribute.setUsage(DynamicDrawUsage)
    return { attribute, src: attribute.array.slice() }
  })
  mesh.culling = { order, records, bounds, slot, mobile: !!spec }
}

function updateStream(records, order, start, stop) {
  for (const { attribute, src } of records) {
    const { array, itemSize } = attribute
    let write = start * itemSize
    for (let i = start; i < stop; i++) {
      const first = order[i] * itemSize
      for (let j = first; j < first + itemSize; j++) array[write++] = src[j]
    }
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(start * itemSize, (stop - start) * itemSize)
    attribute.needsUpdate = true
  }
}

export class InstanceVisibility {
  constructor() {
    this.frustum = new Frustum()
    this.projection = new Matrix4()
  }
  select(view, camera, pixels) {
    camera.updateMatrixWorld()
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const planes = this.frustum.setFromProjectionMatrix(this.projection).planes
    const ortho = camera.isOrthographicCamera
    const threshold = 0.67 / Math.max(1, pixels) / camera.projectionMatrix.elements[5]
    const size2 = threshold * threshold
    const { x: ex, y: ey, z: ez } = camera.position
    const u = view.uniforms
    const frames = u.carriage.value
    const mirror = u.mirrorSide.value !== 0
    const reflectedCar = mirror ? view.sim.walker.car * 4 : 0
    const reach = mirror && view.sim.spec.gangway ? 4 : 0
    for (const mesh of view.scene.children) {
      if (!mesh.visible || !mesh.culling || !mesh.layers.test(camera.layers)) continue
      const { order, records, bounds: b, slot, mobile } = mesh.culling
      const contact = slot ? u.visitors.value[slot - 1] : null
      const sign = contact ? contact.z : 1
      const offset = contact ? contact.y : 0
      let used = 0,
        from = order.length,
        until = 0
      objects: for (let i = 0, idx = 0; i < b.length; i += 6, idx++) {
        const r = b[i + 3],
          y = b[i + 1]
        if (mirror && mobile && Math.abs(b[i + 4] - reflectedCar) > reach) continue
        if (ortho && r < threshold) continue
        let x = b[i],
          z = b[i + 2]
        if (mobile && !mirror) {
          const j = b[i + 4]
          const along = b[i + 5] * sign
          const lateral = offset + x * sign
          const rx = frames[j + 2],
            rz = frames[j + 3]
          x = frames[j] - rz * along + rx * lateral
          z = frames[j + 1] + rx * along + rz * lateral
        }
        if (!ortho && r * r < ((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2) * size2) continue
        for (let j = 0; j < 6; j++) {
          const plane = planes[j],
            normal = plane.normal
          if (normal.x * x + normal.y * y + normal.z * z + plane.constant < -r) continue objects
        }
        if (order[used] !== idx) {
          order[used] = idx
          if (used < from) from = used
          until = used + 1
        }
        used++
      }
      if (from < until) updateStream(records, order, from, until)
      mesh.count = used
    }
  }
}
