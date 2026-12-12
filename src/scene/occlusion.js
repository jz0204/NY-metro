import * as T from 'three'

// In open air cast from the solar direction. In a station use a shallow
// projection from just under the light strips, so roofs do not black out the
// entire room. The casting meshes use the exact same vertex animation as
// the main pass, including both sets of bogie and door transforms.
export class Occlusion {
  constructor(view, vertexShader) {
    this.view = view
    const size = (this.size = Math.min(1664, view.renderer.capabilities.maxTextureSize))
    const depth = new T.DepthTexture(size, size, T.UnsignedIntType)
    depth.minFilter = depth.magFilter = T.LinearFilter
    depth.compareFunction = T.LessEqualCompare
    this.target = new T.WebGLRenderTarget(size, size, { depthTexture: depth, generateMipmaps: false })
    // A run may begin inside a dark tunnel, where the first shadow pass is
    // skipped. A sampler2DShadow still requires a bound comparison texture.
    view.renderer.initRenderTarget(this.target)
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 325)
    this.projection = view.uniforms.lightMatrix.value
    this.config = view.uniforms.lightConfig.value
    view.uniforms.occlusionMap.value = depth
    this.depthOnly = new T.ShaderMaterial({
      uniforms: view.uniforms,
      vertexShader,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
      colorWrite: false,
      side: T.DoubleSide,
    })
    this.aim = new T.Vector3()
    this.dir = new T.Vector3()
    this.focus = new T.Vector3()
    this.skipped = []
  }
  render(location) {
    const view = this.view
    const { camera: eye, renderer, scene, sim: s, uniforms: u } = view
    const lit = location.sky && u.sunlight.value > 0.036 && u.sunAxis.value.y > 0.025
    const interior = s.camera === 'Passenger' && !s.walker.outside
    const cabin = !lit && interior
    if (!lit && !location.station && !cabin) {
      this.config.w = 0
      return
    }
    const cam = this.camera
    const target = this.aim.copy(eye.position)
    // Move the focus partway down the sightline, with all axes in metres.
    const forward = eye.getWorldDirection(this.dir)
    const half = lit ? 46 : cabin ? 12.7 : 24
    target.addScaledVector(forward, half * 0.43)
    const snap = (half * 2) / this.size
    target.x = Math.round(target.x / snap) * snap
    target.z = Math.round(target.z / snap) * snap
    target.y = 0
    const mode = lit ? 1 : cabin ? 2 : 3
    const casterHeight = s.walker.area === 'stairs' ? Math.max(eye.position.y + 1.32, 4) : 4.065
    const top = lit ? 236 : cabin ? 3.074 : casterHeight
    const signature = [
      view.section,
      mode,
      s.d,
      s.door,
      s.power,
      s.away,
      s.walker.car,
      casterHeight,
      u.sunAxis.value.y,
      s.contacts.map((c) => [c.at, c.door, c.slot]),
    ].join()
    // A stationary shadow pass is valid while the player looks around or
    // takes a few steps. Do not continuously redraw a parked train.
    if (
      this.config.w &&
      this.signature === signature &&
      this.focus.distanceToSquared(target) < (half * 0.13) ** 2
    )
      return
    this.signature = signature
    this.focus.copy(target)
    cam.left = cam.bottom = -half
    cam.top = cam.right = half
    cam.far = lit ? 343 : top + 11
    cam.up.set(0, 0, -1)
    cam.position.copy(target)
    if (lit) cam.position.addScaledVector(u.sunAxis.value, top)
    else cam.position.y = top
    cam.lookAt(target)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    this.config.set(1 / this.size, (lit ? 0.034 : 0.009) / cam.far, lit ? 1.18 : 1.72, mode)
    const sky = view.sky.visible
    view.sky.visible = false
    for (const mesh of scene.children) {
      if (!mesh.visible) continue
      if (
        !mesh.isInstancedMesh ||
        mesh.material.transparent ||
        mesh.material.defines?.FOLIAGE ||
        (cabin && mesh.layers.mask === 1 && mesh.material.defines?.FACADES)
      ) {
        mesh.visible = false
        this.skipped.push(mesh)
      }
    }
    const previous = renderer.getRenderTarget()
    scene.overrideMaterial = this.depthOnly
    view.instances.select(view, cam, this.size)
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(previous)
    scene.overrideMaterial = null
    for (const mesh of this.skipped) mesh.visible = true
    this.skipped.length = 0
    view.sky.visible = sky
  }
  dispose() {
    this.target.dispose()
    this.depthOnly.dispose()
  }
}

export const occlusionShader = `
  #ifndef LOW_POWER
    uniform highp sampler2DShadow occlusionMap;
    uniform vec4 lightConfig;
    varying vec3 lightSpace;
    float castVisibility(){
      vec3 p=lightSpace*.5+.5;
      if(lightConfig.w<.5||mirrorSide!=0.||p.z<0.||p.z>1.)return 1.;
      vec2 edge=abs(lightSpace.xy);
      float fade=smoothstep(.74,.995,max(edge.x,edge.y));
      if(fade>=1.)return 1.;
      float radius=lightConfig.z*lightConfig.x;
      float slope=max(abs(dFdx(p.z)),abs(dFdy(p.z)));
      p.z-=lightConfig.y+min(lightConfig.y*3.,.84*slope);
      float vis=.20*texture(occlusionMap,p);
      vis+=.10*texture(occlusionMap,p+vec3(-.938,-.345,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(.142,-.552,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(.934,-.314,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(.441,.267,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(.342,.991,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(-.643,.712,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(-.472,.054,0.)*radius);
      vis+=.10*texture(occlusionMap,p+vec3(-.431,-.998,0.)*radius);
      return mix(vis,1.,fade);
    }
  #endif
`
