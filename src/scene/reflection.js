import { maxCars } from './articulation.js'
import * as T from 'three'

// For a rider, glass sees a reversed view of the actual moving interior.
// Draw the car alone, in carriage-local coordinates, without a world pass
// or glass feedback. Both eyes of the reflection share the main lens.
export class CarReflections {
  constructor(view) {
    this.view = view
    const { uniforms, train } = view
    this.camera = new T.PerspectiveCamera()
    this.camera.layers.set(1)
    for (const mesh of train.meshes) if (!mesh.material.transparent) mesh.layers.enable(1)
    this.surfaces = [-1, 1].map((side) => {
      const target = new T.WebGLRenderTarget(2, 2, {
        type: T.UnsignedByteType,
        minFilter: T.LinearFilter,
        generateMipmaps: false,
      })
      uniforms[side === 1 ? 'rightGlass' : 'leftGlass'].value = target.texture
      return { side, target }
    })
  }
  render() {
    const { camera, scene, renderer, pose, sim, uniforms: u, train } = this.view
    const [x, y, z, yaw, pitch] = pose
    const dims = renderer.getDrawingBufferSize(u.filmSize.value)
    // Bound the cost of specular images on high-DPI screens.
    const ratio = Math.min(0.59, Math.sqrt(450000 / Math.max(1, dims.x * dims.y)))
    const reflected = this.camera
    reflected.projectionMatrix.copy(camera.projectionMatrix)
    reflected.rotation.order = 'YXZ'
    reflected.rotation.set(pitch, yaw, -camera.rotation.z)
    const w = sim.spec.width / 2 - 0.056
    const first = train.meshes[0].visible
    const sin = Math.sin(yaw)
    const half = Math.atan(camera.aspect * Math.tan((camera.fov * Math.PI) / 360))
    // A steep downward angle can expose both sides in a wide frame.
    const edge = Math.sin(Math.min(half + Math.abs(pitch) * 0.59 + 0.087, Math.PI / 2))
    train.visible(true)
    for (const { side, target } of this.surfaces) {
      if (side * sin < -edge) continue
      target.setSize(Math.max(1, Math.round(dims.x * ratio)), Math.max(1, Math.round(dims.y * ratio)))
      reflected.position.set(side * 2 * w - x, y, z % sim.spec.length)
      u.mirrorSide.value = side
      this.view.instances.select(this.view, reflected, target.height)
      renderer.setRenderTarget(target)
      renderer.render(scene, reflected)
    }
    u.mirrorSide.value = 0
    renderer.setRenderTarget(null)
    train.visible(first)
  }
  dispose() {
    this.surfaces.forEach((s) => s.target.dispose())
  }
}

// Mirror the actual station in the nearest steel wall and glass. A reflected
// eye and an oblique near plane keep everything behind the glass out of the
// image. The same pass handles the train on the other edge of an island.
export class PlatformReflections {
  constructor(view) {
    this.view = view
    this.camera = new T.PerspectiveCamera()
    this.normal = new T.Vector3()
    this.anchor = new T.Vector3()
    this.direction = new T.Vector3()
    this.clip = new T.Plane()
    this.corner = new T.Vector4()
    this.plane = new T.Vector4()
    this.target = new T.WebGLRenderTarget(2, 2, {
      type: view.renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
    })
  }
  render() {
    const { camera: eye, uniforms: u, renderer, scene, sim: s } = this.view
    const w = s.walker,
      side = w.platform.side
    u.shell.value.set(0, 0, 0)
    const across = Math.sin(w.yaw) * side > 0.01
    const contact = across && s.contacts.find((c) => c.lane * side > 0 && Math.abs(c.lane - w.x) < 8.6)
    if ((across && !contact) || (!across && s.away)) return
    const spec = contact ? contact.spec : s.spec
    const lane = contact ? contact.lane : 0
    const z = contact
      ? spec.total * 0.5 + (contact.reverse ? -1 : 1) * (contact.at - s.d - s.spec.total * 0.5 + w.z)
      : w.z
    if (z < -14 || z > spec.total + 14) return
    const nose = z < -0.64 || z > spec.total + 0.64
    const slot = contact ? contact.slot : 0
    const index = Math.min(spec.cars - 1, Math.max(0, Math.floor(z / spec.length)))
    const j = (slot * maxCars + index) * 4,
      t = u.carriage.value
    const face = contact ? -side : side
    const x = lane + face * (spec.width * 0.5 - 0.041)
    const N = this.normal.set(face * t[j + 2], 0, face * t[j + 3]).normalize()
    const origin = this.anchor.set(t[j], 0, t[j + 1]).addScaledVector(N, face * (nose ? lane : x))
    if (nose) {
      const heading = (z < 0 ? 1 : -1) * (contact?.reverse ? -1 : 1)
      N.set(t[j + 3] * heading, 0, -t[j + 2] * heading).normalize()
      origin.addScaledVector(N, spec.length * 0.5 + 0.144)
    }
    const d = this.clip.setFromNormalAndCoplanarPoint(N, origin).distanceToPoint(eye.position)
    if (d < 0.1 || d > 14) return
    const cam = this.camera
    const direction = eye.getWorldDirection(this.direction).reflect(N)
    cam.position.copy(eye.position).addScaledVector(N, -2 * d)
    cam.up.set(0, 1, 0).applyQuaternion(eye.quaternion).reflect(N)
    cam.lookAt(this.anchor.copy(cam.position).add(direction))
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(eye.projectionMatrix)
    // Replace the clip-space near plane with the mirror plane (Lengyel).
    const plane = this.clip.applyMatrix4(cam.matrixWorldInverse)
    const clip = this.plane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const corner = this.corner
      .set(Math.sign(clip.x), Math.sign(clip.y), 1, 1)
      .applyMatrix4(eye.projectionMatrixInverse)
    const dot = clip.dot(corner)
    if (dot <= 0.0001) return
    clip.multiplyScalar(2 / dot)
    const m = cam.projectionMatrix.elements
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + 1
    m[14] = clip.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    const dims = renderer.getDrawingBufferSize(u.filmSize.value)
    const scale = Math.min(0.64, Math.sqrt(395000 / Math.max(1, dims.x * dims.y)))
    this.target.setSize(Math.max(1, Math.round(dims.x * scale)), Math.max(1, Math.round(dims.y * scale)))
    u.exterior.value = null
    const old = renderer.getRenderTarget()
    const unit = slot ? this.view.visitors[slot - 1] : this.view.train
    const others = slot ? null : this.view.trail
    const first = unit.meshes[0]?.visible,
      rest = others?.meshes[0]?.visible
    unit.visible(false)
    others?.visible(false)
    this.view.instances.select(this.view, cam, this.target.height)
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(old)
    unit.visible(first)
    others?.visible(rest)
    u.shell.value.set(4 + slot, nose ? (z < 0 ? 0 : spec.total) : x, nose ? 2 : face)
    u.exterior.value = this.target.texture
  }
  dispose() {
    this.target.dispose()
  }
}
