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
