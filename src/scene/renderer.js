import { islandBoarding } from '../encounters.js'
import { Crowd } from '../crowd.js'
import { People } from './commuters.js'
import { endShapes } from './ends.js'
import { r211Shapes } from './r211.js'
import { switchHit, updatePanel, wiperAngle, cabVertex } from '../cab.js'
import { illumination } from '../sky'
import { backdrop, landscapes } from './horizon'
import { riderFrame, positionCars, poses, articulatedShader, project } from './articulation.js'
import { flatten, packedVertex, motionVertex, motionFragment, Visibility } from './software'
import { prepareInstances, InstanceVisibility } from './visibility'
import { sash, weatherseal, crown, tube, seatPan, vaultProfile } from './profiles'
import { shading, skyLight, Lens } from './lighting'
import { Occlusion } from './occlusion'
import { surfaceScan } from './relief'
import { CarReflections, PlatformReflections } from './reflection'
import { assignCars } from '../infrastructure'
import { asset } from '../assets'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { point, clamp } from '../network'
import { buildTrain } from './train'
import { buildWorld, site } from './world'
import { foliage } from './streets'
import { instruments, panelMonitor, refreshBoards, routeSigns } from './signs'

// All scenery is specified in track coordinates: x to the right of the train,
// y above the rail head, -z in the direction of travel. Bend the railway
// along the mapped alignment and move each car as a separate rigid body.
function survey(route, s) {
  const [x, y] = point(route, s)
  const [a, b] = point(route, s - 6),
    [c, d] = point(route, s + 6)
  const angle = Math.atan2(d - b, c - a)
  return [1.81 * x, 1.81 * y, -Math.sin(angle), Math.cos(angle)]
}
function trackTexture(route, offset) {
  const rows = Math.ceil((route.meters.at(-1) + 2048) / 1024)
  const samples = new Float32Array(4 * 256 * rows)
  for (let i = 0; i < samples.length / 4; i++) samples.set(survey(route, i * 4 - 1024 + offset), i * 4)
  const texture = new T.DataTexture(samples, 256, rows, T.RGBAFormat, T.FloatType)
  texture.needsUpdate = true
  return texture
}
const vertex = `
  ${articulatedShader}
  attribute vec4 surface;
  uniform float mirrorSide;
  uniform mat4 lightMatrix;
  varying vec3 lightSpace;
  uniform highp sampler2D track;
  uniform float distanceAlong, door, doorSide, power;
  uniform float halfWidth;
  ${cabVertex}
  varying vec3 coord, n, viewDir, tint;
  varying vec2 texUV,across;
  flat varying vec3 properties;
  vec4 frame(int i){return texelFetch(track,ivec2(i%256,i/256),0);}
  void main(){
    vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
    if(surface.z>7.5){
      n=normalize(mat3(instanceMatrix)*normal);
      across=vec2(1.,0.);
      viewDir=cameraPosition-p;
      coord=p;
      tint=instanceColor;
      #ifdef FACADES
        texUV=uv*vec2(max(1.,floor(.5+length(instanceMatrix[0].xyz)/13.)),max(.28,length(instanceMatrix[1].xyz)/13.1));
      #else
        texUV=uv;
      #endif
      properties=vec3(surface.xy,2.);
      lightSpace=(lightMatrix*vec4(p,1.)).xyz;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.);
      return;
    }
    int slot=int(max(0.,surface.z-4.));
    mat3 basisScale=mat3(instanceMatrix);
    vec3 scales=vec3(dot(basisScale[0],basisScale[0]),dot(basisScale[1],basisScale[1]),dot(basisScale[2],basisScale[2]));
    n=normalize(basisScale*(normal/max(vec3(.00000001),scales)));
    float direction=1.;
    float local=p.z;
    if(slot>0){
      vec4 v=visitors[slot-1];
      direction=v.z;
      if(surface.w> -1.5&&p.x*v.w>0.)local+=surface.w*abs(v.w);
      p.x=v.y+v.z*p.x;
      p.z=v.z*local-v.x;
    } else if(surface.z>2.5){
      if(surface.w>1.5){
        animatePanel(p,n,surface.w);
        local=p.z;
      }else if(surface.w> -1.5&&p.x*doorSide>0.)local+=surface.w*door;
      p.z=local-distanceAlong;
    }

    vec4 f;
    if(surface.z>2.5){
      f=surface.w< -1.5?jointPose(local,slot):carPose(instanceMatrix[3].z,local,slot);
    }else{
      float s=(1024.-p.z)*.25;
      f=mix(frame(int(s)),frame(int(s)+1),fract(s));
    }
    vec2 right=normalize(f.zw);
    across=right;
    vec3 world=vec3(f.x+p.x*right.x,p.y,f.y+p.x*right.y);
    mat3 basis=mat3(vec3(right.x,0.,right.y),vec3(0.,1.,0.),vec3(-right.y,0.,right.x));
    n.xz*=direction;
    viewDir=(cameraPosition-world)*basis;
    coord=vec3(p.xy,p.z+distanceAlong);
    if(mirrorSide!=0.){
      world=coord;
      across=vec2(1.,0.);
      viewDir=cameraPosition-world;
    }
    properties=surface.xyz;
    tint=instanceColor;
    texUV=uv;
    #ifdef TIMBER
      texUV=vec2((coord.z-distanceAlong)/2.54,coord.x*.52+coord.y*.632);
    #endif
    #ifdef CERAMIC
      vec3 boxSize=sqrt(scales);
      float along=abs(normal.x)>.9?boxSize.z:boxSize.x;
      texUV*=vec2(max(1.,floor(.5+along/.994)),max(1.,boxSize.y/1.17));
    #endif
    #ifdef CAR_FLOOR
      texUV*=vec2(1.,max(1.,floor(.5+length(instanceMatrix[2].xyz)/2.9)));
    #endif
    #ifdef STAINLESS
      vec3 span=sqrt(scales);
      if(span.z>3.1){
        if(abs(normal.y)>.99)texUV.y*=max(1.,floor(.5+span.z/2.));
        else if(abs(normal.x)>.9)texUV.x*=max(1.,floor(.5+span.z/2.));
      }
    #endif
    // Center on the viewer before projecting to preserve depth precision
    // across both the kilometer-scale route and millimeter-scale cab trim.
    lightSpace=(lightMatrix*vec4(world,1.)).xyz;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(world-cameraPosition),1.);
  }
`
const up = new T.Vector3(0, 1, 0)
const dummy = new T.Object3D(),
  shade = new T.Color()
const triangle = new T.BufferGeometry()
triangle.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3))
triangle.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
triangle.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2))
const geometries = {
  triangle,
  sash: sash(),
  seal: weatherseal(),
  bench: seatPan(false),
  ...r211Shapes,
  ...endShapes,
  bucket: seatPan(true),
  crown: crown(),
  canopy: foliage(96),
  sapling: foliage(38),
  vault: vaultProfile('shell'),
  rib: vaultProfile('rib'),
  tympanum: vaultProfile('end'),
  lining: tube(false),
  flange: tube(true),
  plane: new T.PlaneGeometry(),
  gauge: new T.CircleGeometry(0.5, 48),
  box: new T.BoxGeometry(),
  round: new RoundedBoxGeometry(1, 1, 1, 1, 0.1),
  rod: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  disk: new T.CylinderGeometry(0.5, 0.5, 1, 32),
  dot: new T.SphereGeometry(0.5, 8, 6),
}
// A batch costs one draw per geometry/material pair, regardless of car count.
export class Batch {
  constructor(view) {
    this.view = view
    this.items = new Map()
    this.group = 0
    this.slide = 0
    this.side = 1
    this.z = 0
    this.meshes = []
  }
  add(shape, x, y, z, w, h, d, tint, metal = 0, glow = 0, image = '', rx = 0, ry = 0, rz = 0) {
    const id = shape + ':' + image
    let list = this.items.get(id)
    if (!list) this.items.set(id, (list = { shape, image, matrices: [], colors: [], props: [] }))
    if (this.reverse) {
      x = -x
      z = -z
    }
    dummy.position.set(x * this.side, y, z + this.z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(rx, ry * this.side, rz * this.side)
    if (this.reverse) dummy.rotateOnWorldAxis(up, Math.PI)
    dummy.updateMatrix()
    list.matrices.push(dummy.matrix.clone())
    list.colors.push(tint)
    list.props.push(metal, glow, this.group, this.slide)
  }
  roof(a, b, c, y, col, image = '') {
    // A basis with two non-orthogonal edge vectors maps the reference
    // triangle to each ear of the triangulated footprint.
    this.add('triangle', a.x, y, a.y, 1, 1, 1, col, 0, 0, image)
    const matrix = this.items.get('triangle:' + image).matrices.at(-1)
    if ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y) > 0) [b, c] = [c, b]
    matrix.set(b.x - a.x, 0, c.x - a.x, a.x, 0, 1, 0, y, b.y - a.y, 0, c.y - a.y, a.y, 0, 0, 0, 1)
  }
  box(...args) {
    this.add('box', ...args)
  }
  round(...args) {
    this.add('round', ...args)
  }
  pole(x, y, z, r, h, c = 0x7b858b, metal = 1.1, rx = 0, rz = 0) {
    this.add('rod', x, y, z, r, h, r, c, metal, 0, '', rx, 0, rz)
  }
  disc(x, y, z, r, c, glow = 0, metal = 0, h = 0.016, image = '') {
    this.add('disk', x, y, z, r, h, r, c, metal, glow, image, Math.PI / 2)
  }
  draw() {
    if (this.view.low) return flatten(this, geometries)
    for (const { shape, image, matrices, colors, props } of this.items.values()) {
      const geo = geometries[shape].clone()
      geo.setAttribute('surface', new T.InstancedBufferAttribute(new Float32Array(props), 4))
      const mesh = new T.InstancedMesh(geo, this.view.mat(image), matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, shade.setHex(colors[i], T.LinearSRGBColorSpace))
      })
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      prepareInstances(mesh, this, shape)
      this.meshes.push(mesh)
      this.view.scene.add(mesh)
    }
    this.items.clear()
  }
  visible(v) {
    for (const mesh of this.meshes) mesh.visible = v
  }
  dispose() {
    for (const mesh of this.meshes) {
      this.view.scene.remove(mesh)
      mesh.geometry.dispose()
      mesh.dispose?.()
    }
    this.meshes = []
  }
}

export class View {
  constructor(canvas, operation, data, quality = 'auto') {
    const context = canvas.getContext('webgl2', {
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    })
    if (!context) throw Error('WebGL2 unavailable')
    const info = context.getExtension('WEBGL_debug_renderer_info')
    const gpu = context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER)
    this.low =
      quality === 'fast' || (quality !== 'fine' && /swiftshader|llvmpipe|software rasterizer/i.test(gpu))
    const renderer = (this.renderer = new T.WebGLRenderer({ canvas, context, antialias: false }))
    renderer.setPixelRatio(this.low ? 0.8 : Math.min(devicePixelRatio, quality === 'fine' ? 2 : 1.5))
    this.lens = new Lens(renderer, this.low)
    this.dirty = true
    if (this.low) this.visibility = new Visibility()
    else this.instances = new InstanceVisibility()
    this.camera = new T.PerspectiveCamera(73, 1, 0.044, 11500)
    this.focus = 1
    this.scene = new T.Scene()
    this.scene.background = new T.Color(0x0a0c11)
    this.sim = operation
    this.passages = data.passingStops?.(operation.p) ?? []
    this.localServices = new Map(this.passages.map((item) => [item.stop, item.route]))
    this.numbers = assignCars(data.survey?.inventory, operation.train, operation.spec)
    this.data = data
    this.offset = operation.p.rail ? operation.spec.total * 0.5 : 0
    this.uniforms = {
      track: { value: trackTexture(operation.p, this.offset) },
      mirrorSide: { value: 0 },
      lightMatrix: { value: new T.Matrix4() },
      lightConfig: { value: new T.Vector4(0, 0, 0, 0) },
      occlusionMap: { value: null },
      interiorGlass: { value: 0 },
      leftGlass: { value: null },
      rightGlass: { value: null },
      filmSize: { value: new T.Vector2() },
      exterior: { value: null },
      shell: { value: new T.Vector3() },
      visitors: { value: [new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 0, 0, 0)] },
      bodies: { value: [new T.Vector2(1, 0), new T.Vector2(1, 0)] },
      oppositeLamps: { value: new T.Vector2(0, 0) },
      fastMotion: { value: 0 },
      power: { value: 0 },
      switchState: { value: new Float32Array(8) },
      wiperSweep: { value: 0 },
      doorSide: { value: 1 },
      doorOpen: { value: 0 },
      newCabin: { value: operation.spec.model.startsWith('R211') ? 1 : 0 },
      trainPresent: { value: 1 },
      halfWidth: { value: operation.spec.width / 2 },
      carLength: { value: operation.spec.length },
      carLast: { value: operation.spec.cars - 1 },
      carriage: { value: poses() },
      doorPitch: { value: (operation.spec.length - 4.64) / (operation.spec.doors - 1) },
      upholstery: {
        value: new T.Vector3(
          ...(/^R(46|62|68)/.test(operation.spec.model)
            ? [0.43, 0.148, 0.036]
            : operation.spec.model.startsWith('R211')
              ? [0.018, 0.054, 0.17]
              : [0.26, 0.318, 0.472]),
        ),
      },
      platformSide: { value: 1 },
      platformEdge: { value: operation.spec.width * 0.5 + 0.115 },
      platformWidth: { value: 5.2 },
      sunlight: { value: 1 },
      skyMix: { value: new T.Vector3(1, 0, 0) },
      sunAxis: { value: new T.Vector3(-0.74, 0.36, 0.28).normalize() },
      distanceAlong: { value: 0 },
      door: { value: 0 },
      daylight: { value: 0 },
      platform: { value: 0 },
      time: { value: 0 },
    }
    this.images = new Map()
    this.materials = new Map()
    this.runningMaterials = new Map()
    this.loader = new T.TextureLoader()
    this.crowd = new Crowd(operation, this.passages)
    if (operation.crowds !== 'off') this.people = new People(this)
    this.headX = 0
    this.headY = 0
    this.dashboard = instruments(this)
    this.monitor = panelMonitor(this)
    this.monitor(operation)
    this.visitors = [null, null]
    this.train = buildTrain(this)
    this.trail = buildTrain(this, false, true)
    this.detailedCar = 1
    this.sky = new T.Mesh(
      new T.SphereGeometry(367, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        uniforms: {
          sunAxis: this.uniforms.sunAxis,
          skyMix: this.uniforms.skyMix,
          sunlight: this.uniforms.sunlight,
        },
        fragmentShader: skyLight,
      }),
    )
    this.sky.renderOrder = -1
    this.scene.add(this.sky)
    this.resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas
      renderer.setSize(w, h, false)
      this.dirty = true
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    })
    this.resize.observe(canvas)
    this.elapsed = 0
  }
  paint(name, w, h, draw, refresh = false) {
    this.activeGraphics?.add(name)
    if (this.images.has(name)) {
      if (refresh) {
        const texture = this.images.get(name)
        draw(texture.image.getContext('2d'), w, h)
        texture.needsUpdate = true
      }
      return name
    }
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    draw(canvas.getContext('2d'), w, h)
    const tex = new T.CanvasTexture(canvas)
    tex.anisotropy = 4
    this.images.set(name, tex)
    return name
  }
  mat(image) {
    if (!this.materials.has(image)) {
      const halo = image === 'halo',
        glass = image === 'glass'
      const landscape = landscapes.includes(image)
      if (image && !halo && !landscape && !this.images.has(image)) {
        const texture = this.loader.load(asset('/img/' + (glass ? 'mat3' : image) + '.webp'), () => {
          this.dirty = true
        })
        if (image.startsWith('block') || ['mat1', 'mat3', 'skin3', 'skin2', 'mat0', 'oak'].includes(image))
          texture.wrapS = texture.wrapT = T.RepeatWrapping
        texture.anisotropy = 4
        this.images.set(image, texture)
      }
      const defines = halo ? { HALO: 1 } : glass ? { GLASS: 1 } : image ? { PAINT: 1 } : {}
      if (this.low) defines.LOW_POWER = 1
      if (landscape) {
        delete defines.PAINT
        defines[image.toUpperCase()] = 1
      }
      const bump = {
        skin0: '.026',
        skin1: '.009',
        skin2: '.001',
        blueFloor: '.00074',
        skin3: '.00022',
        mat0: '.009',
        mat1: '.0028',
        mat2: '.0045',
        mat3: '.00024',
        tactile: '.008',
        oak: '.0033',
      }
      if (bump[image]) defines.BUMP = bump[image]
      if (image === 'skin3' || image === 'mat3') defines.STAINLESS = 1
      if (image === 'skin2' || image === 'blueFloor') defines.CAR_FLOOR = 1
      if (image === 'mat1') defines.CERAMIC = 1
      if (image === 'oak') defines.TIMBER = 1
      if (image === 'leaves') defines.FOLIAGE = 1
      if (image.startsWith('block')) {
        defines.FACADES = 1
        defines.BLOCK_STYLE = Number(image.at(-1))
      }
      const relief = surfaceScan(this, image, defines)
      const mat = new T.ShaderMaterial({
        uniforms: { ...this.uniforms, ...relief, image: { value: this.images.get(image) ?? null } },
        vertexShader: this.low ? packedVertex : vertex,
        fragmentShader: landscape ? backdrop : shading,
        defines,
        transparent: halo || glass,
        depthWrite: !halo && !glass,
        side: glass || image === 'leaves' ? T.DoubleSide : T.FrontSide,
        blending: halo ? T.AdditiveBlending : T.NormalBlending,
      })
      this.materials.set(image, mat)
    }
    return this.materials.get(image)
  }
  motionMaterial(image) {
    if (landscapes.includes(image)) return this.mat(image)
    if (!this.runningMaterials.has(image)) {
      const source = this.mat(image)
      const mat = new T.ShaderMaterial({
        uniforms: source.uniforms,
        vertexShader: motionVertex,
        fragmentShader: motionFragment,
        defines: source.defines,
        blending: source.blending,
        side: source.side,
        transparent: source.transparent,
        depthWrite: source.depthWrite,
      })
      this.runningMaterials.set(image, mat)
    }
    return this.runningMaterials.get(image)
  }
  look(dx, dy) {
    if (this.sim.camera === 'Passenger') {
      this.sim.walker.look(dx * 0.0045, dy * 0.0045)
    } else if (this.sim.camera === 'Cab') {
      this.headX = clamp(this.headX + dx * 0.004, -1.55, 1.55)
      this.headY = clamp(this.headY - dy * 0.004, -0.94, 0.96)
    }
    this.dragged = performance.now()
    this.dirty = true
  }
  zoom(delta) {
    this.focus = clamp(this.focus * Math.exp(delta * 0.00095), 0.51, 1.17)
    this.dirty = true
  }
  center() {
    this.headX = this.headY = 0
    this.focus = 1
    this.dirty = true
  }
  resetLook() {
    const w = this.sim.walker
    if (this.sim.camera === 'Passenger') w.face(w.outside ? -w.platform.side * 1.82 : -0.05)
    this.center()
  }
  hit(clientX, clientY) {
    if (!this.pose) return
    const s = this.sim,
      w = s.walker
    const [x, y, z, yaw, pitch] = this.pose
    const canvas = this.renderer.domElement,
      b = canvas.getBoundingClientRect()
    const m = Math.tan((this.camera.fov * Math.PI) / 360)
    const u = (((clientX - b.left) * 2) / b.width - 1) * this.camera.aspect * m
    const v = (1 - ((clientY - b.top) * 2) / b.height) * m
    const front = Math.cos(pitch) - Math.sin(pitch) * v
    const dx = front * Math.sin(yaw) + u * Math.cos(yaw)
    const dy = Math.sin(pitch) + v * Math.cos(pitch)
    const dz = -front * Math.cos(yaw) + u * Math.sin(yaw)
    if (s.camera === 'Cab') {
      const deck = (2.233 - y) / dy
      if (deck > 0 && s.mode === 'drive') {
        const part = switchHit(x + deck * dx, z + deck * dz)
        if (part) return part
      }
      const button = (2.247 - y) / dy
      if (button > 0 && Math.hypot(x + button * dx - 0.818, z + button * dz - 0.393) < 0.059) return 'horn'
      const t = (0.249 - z) / dz
      const ax = x + dx * t,
        ay = y + dy * t
      if (t > 0 && ax > 0.924 && ax < 1.21 && ay > 2.14 && ay < 2.63) return 'lever'
      if (t > 0 && ax > 0.425 && ax < 0.68 && ay > 2.13 && ay < 2.33) return 'open'
      return
    }
    if (w.area === 'stairs') return
    const side = w.platform.side
    const a = (side * s.spec.width * 0.5 - x) / dx
    if (
      w.canCross &&
      a > 0 &&
      a < 3.2 &&
      Math.abs(z + dz * a - w.nearestDoor) < 0.68 &&
      y + dy * a > 1.1 &&
      y + dy * a < 3.1
    )
      return 'door'
    if (w.outside) {
      const top = (1.604 - y) / dy
      const back = (side * (w.platform.edge + 3.019) - x) / dx
      for (const distance of [top, back]) {
        if (!(distance > 0 && distance < 4.357)) continue
        const h = y + dy * distance
        if (h < 1.574 || h > 2.144) continue
        const [place, gap] = w.benchNear(x + dx * distance, z + dz * distance)
        if (gap < 0.482) {
          this.seatTarget = place
          return 'seat'
        }
      }
      const t = (side * (w.platform.edge + w.platform.width + 0.115) - x) / dx
      if (t > 0 && t < 3.25 && y + dy * t > 1.1 && y + dy * t < 3.1 && islandBoarding(s, z + dz * t, 0.64))
        return 'adjacent'
      return
    }
    const bck = (1.56 - z) / dz
    if (bck > 0 && bck < 3.6 && Math.abs(x + dx * bck) < 0.51 && y + dy * bck < 3.15) return 'cab'
    const sideWall = (Math.sign(dx) * (s.spec.width * 0.5 - 0.065) - x) / dx
    const h = y + dy * sideWall
    const windowAt = z + dz * sideWall
    if (
      sideWall > 0 &&
      sideWall < 3.2 &&
      h > 2.089 &&
      h < 2.733 &&
      w.windowSeats.some((seat) => Math.abs(windowAt - seat.z - w.car * s.spec.length) < 0.611)
    ) {
      this.windowAt = windowAt
      return dx < 0 ? 'left' : 'right'
    }
    const seat = (1.65 - y) / dy
    if (seat > 0 && seat < 3.1) {
      const [place, range] = w.placeNear(x + dx * seat, z + dz * seat)
      if (range < 0.349) {
        this.seatTarget = place
        return 'seat'
      }
    }
  }
  update(dt) {
    refreshBoards(this)
    const s = this.sim,
      { camera, uniforms: u } = this
    const { d, speed, spec } = s
    const walker = s.walker
    const panel = updatePanel(s, u.switchState.value)
    u.wiperSweep.value = wiperAngle(s.wiperPhase)
    const seat = s.camera === 'Passenger',
      front = s.camera === 'Cab'
    const moving =
      !s.paused &&
      !!(
        s.speed > 0 ||
        s.wiperPhase > 0 ||
        (s.door > 0 && s.door < 1) ||
        Math.hypot(walker.vx, walker.vz) > 0.1 ||
        (performance.now() - (this.dragged ?? -1000) < 190 && !s.paused)
      )
    const showVisitors =
      !this.low || s.paused || !seat || walker.outside || Math.abs(Math.sin(walker.yaw)) > 0.37
    const nearby = showVisitors ? s.contacts : []
    const passing = !s.paused && nearby.some((t) => t.speed > 0 || (t.door > 0 && t.door < 1))
    const otherAt = nearby
      .map((t) => [t.slot, t.train.id, this.low && !moving ? Math.round(t.at * 1.65) : t.at, t.door, t.lane])
      .join()
    const lightTime = s.sky === 'local' ? Math.floor(s.clock / 15) : s.sky
    if (lightTime !== this.lastLightTime) {
      const { axis, sun, day, twilight, lights } = illumination(s.sky, s.clock)
      this.lastLightTime = lightTime
      u.sunAxis.value.set(...axis)
      u.skyMix.value.set(day, twilight, lights)
      u.sunlight.value = sun
    }
    const inhabitants = s.crowds !== 'off'
    if (inhabitants) this.people ??= new People(this)
    const animate = inhabitants && this.people.floor && (!front || s.aligned || moving)
    const signature = [
      s.crowds,
      animate ? Math.floor(s.clock * (this.low ? 3 : 30)) : 0,
      lightTime,
      panel,
      s.wiperPhase,
      d,
      speed,
      moving,
      s.camera,
      s.door,
      s.power,
      this.headX,
      this.headY,
      otherAt,
      walker.x,
      walker.z,
      walker.eyeHeight,
      walker.yaw,
      walker.pitch,
      walker.sitting,
      s.i,
      s.visit?.kind,
    ].join()
    if (!this.dirty && this.signature === signature) return
    this.dirty = false
    this.signature = signature
    if (this.low) {
      const { clientWidth: w, clientHeight: h } = this.renderer.domElement
      const pixels = moving ? 201000 : passing ? 417000 : 1040000
      const ratio = Math.min(moving ? 0.75 : 1.15, Math.sqrt(pixels / Math.max(1, w * h)))
      if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio)
    }
    const span = this.low ? 48 : 124
    const section = Math.floor((d - (seat ? walker.z : 0)) / span)
    if (this.low && !spec.gangway && seat && walker.car > 0 && walker.car !== this.detailedCar) {
      this.trail.dispose()
      this.detailedCar = walker.car
      this.trail = buildTrain(this, false, true, walker.car)
    }
    if (this.section !== section) {
      this.section = section
      this.environment?.dispose()
      this.activeGraphics = new Set()
      this.environment = buildWorld(this, section * span)
      // A long run can pass dozens of platforms. Keep the signs used by the
      // current world and release the CPU canvases and GPU copies behind it.
      for (const key of this.worldGraphics ?? []) {
        if (this.activeGraphics.has(key)) continue
        this.images.get(key)?.dispose()
        this.images.delete(key)
        for (const map of [this.materials, this.runningMaterials]) {
          map.get(key)?.dispose()
          map.delete(key)
        }
        if (key.startsWith('countdown')) this.boards?.delete(key.slice(9))
      }
      this.worldGraphics = this.activeGraphics
      this.activeGraphics = null
    }
    if (!s.paused) this.elapsed += dt * s.rate
    const time = this.elapsed
    if (s.camera !== this.lastView) {
      this.center()
      this.lastView = s.camera
    }
    const bob = clamp(speed / 18, 0, 1) * (0.007 * Math.sin(d * 1.41) + 0.004 * Math.sin(time * 6.1))
    const sway = 0.012 * Math.sin(d * 0.19) + 0.005 * Math.sin(time * 2.2)
    const platform = walker.platform
    let [x, y, z, yaw, pitch, fov] = seat
      ? [walker.x, walker.eyeHeight, walker.z, walker.yaw, walker.pitch, 73]
      : [0.748, 2.624, 0.615, 0.012 + this.headX, -0.258 + this.headY, 80]
    if (front || !walker.outside) {
      x += sway
      y += bob
    }
    this.pose = [x, y, z, yaw, pitch]
    const frames = u.carriage.value
    const centre = d + this.offset - 0.5 * spec.total
    if (centre !== this.posedAt) {
      this.posedAt = centre
      positionCars(frames, s.p, spec, centre)
    }
    const [fx, fz, rx, rz] =
      seat && walker.outside ? survey(s.p, d - z + this.offset) : riderFrame(frames, spec, z)
    camera.position.set(fx + rx * x, y, fz + rz * x)
    camera.rotation.order = 'YXZ'
    camera.rotation.set(
      pitch,
      Math.atan2(-rz, rx) - yaw,
      seat ? walker.lean + (walker.outside ? 0 : sway * 0.35) : 0,
    )
    const newFov = (fov + (camera.aspect < 1 ? (front ? 11 : 15) : 0)) * this.focus
    if (camera.fov !== newFov) {
      camera.fov = newFov
      camera.updateProjectionMatrix()
    }
    const location = site(this, d - z)
    u.distanceAlong.value = d
    u.time.value = time
    u.door.value = s.door * s.door * (3 - 2 * s.door)
    u.daylight.value = location.sky ? 1 : 0
    u.power.value = s.power / 5
    u.platformSide.value = location.platform.side
    u.platformEdge.value = location.platform.edge
    u.platformWidth.value = location.platform.width
    const neighbor = location.platform.section?.faces[0]
    if (location.station && neighbor) {
      const side = location.platform.side
      u.oppositeLamps.value.set((neighbor.lo + 0.74) * side, (neighbor.hi - 0.74) * side)
    } else u.oppositeLamps.value.set(0, 0)
    u.trainPresent.value = s.away ? 0 : 1
    if (this.people?.floor) {
      const population = this.crowd.list(this.pose, s.crowds, this.low)
      const t = [0, 0, 0, 0]
      for (const a of population) {
        if (a.inside) {
          const [wx, wz, rx, rz] = riderFrame(frames, spec, a.z)
          t[0] = wx + rx * a.x
          t[1] = wz + rz * a.x
          t[2] = rx
          t[3] = rz
        } else project(u.track.value.image.data, a.x, a.z - d, t)
        a.wx = t[0]
        a.wz = t[1]
        const co = Math.cos(a.yaw),
          si = Math.sin(a.yaw)
        a.rx = t[2] * co + t[3] * si
        a.rz = t[3] * co - t[2] * si
      }
      this.people.place(population, time)
    }
    u.doorSide.value = platform.side
    u.doorOpen.value = s.open ? 1 : 0
    u.platform.value = location.station ? 1 : 0
    this.sky.visible = location.sky
    this.sky.position.copy(camera.position)
    for (let j = 0; j < this.visitors.length; j++) {
      const contact = nearby.find((t) => t.slot === j + 1)
      const location = u.visitors.value[j]
      let unit = this.visitors[j]
      if (!contact) {
        location.set(0, 0, 0, 0)
        unit?.visible(false)
        continue
      }
      const { slot, spec, train, reverse, at, lane, door, side } = contact
      const service = [train.id, train.p.dest, train.p.line].join('/')
      if (unit?.service !== service) {
        const numbers = assignCars(this.data.survey?.inventory, train, spec)
        routeSigns(this, train.p, spec, numbers, 'visitor' + slot)
        if (unit?.model !== spec.model || unit?.cars !== spec.cars) {
          unit?.dispose()
          this.visitors[j] = unit = buildTrain(this, contact)
          unit.model = spec.model
          unit.cars = spec.cars
        }
        unit.service = service
      }
      const sign = reverse ? -1 : 1
      location.set(
        at + sign * spec.total * 0.5 - this.offset,
        lane,
        sign,
        side * door * door * (3 - 2 * door),
      )
      u.bodies.value[j].set(spec.length, spec.cars - 1)
      positionCars(frames, s.p, spec, at, reverse, slot)
      unit.visible(true)
    }
    this.trail.visible(!s.away && !front && (spec.gangway || !seat || walker.outside || walker.car > 0))
    // Open gangways give a sightline through all five cars on the G.
    this.train.visible(!s.away && (spec.gangway || !(seat && !walker.outside && walker.car > 0)))
    if (front) {
      this.dashboard(s)
      this.monitor(s)
    }
    const fast = this.low && moving
    if (this.visibility) {
      this.visibility.prepare(this)
      for (const batch of [this.environment, this.train, this.trail, ...this.visitors])
        this.visibility.select(batch, fast)
    }
    u.fastMotion.value = fast ? 1 : 0
    u.interiorGlass.value = seat && !walker.outside ? 1 : 0
    if (!this.low) {
      this.shadows ??= new Occlusion(this, vertex)
      this.shadows.render(location)
    }
    u.shell.value.set(0, 0, 0)
    if (!this.low && seat && walker.area === 'platform') {
      this.platformGlass ??= new PlatformReflections(this)
      this.platformGlass.render()
    }
    if (u.interiorGlass.value && !this.low) {
      this.reflections ??= new CarReflections(this)
      this.reflections.render()
    }
    this.instances?.select(this, camera, this.renderer.domElement.height)
    this.lens.render(this.scene, camera, fast)
  }
  dispose() {
    this.resize.disconnect()
    this.train.dispose()
    this.trail.dispose()
    for (const unit of this.visitors) unit?.dispose()
    this.sky.geometry.dispose()
    this.sky.material.dispose()
    this.environment?.dispose()
    for (const mat of this.materials.values()) mat.dispose()
    for (const mat of this.runningMaterials.values()) mat.dispose()
    for (const tex of this.images.values()) tex.dispose()
    this.uniforms.track.value.dispose()
    this.platformGlass?.dispose()
    this.shadows?.dispose()
    this.people?.dispose()
    this.reflections?.dispose()
    this.lens.dispose()
    this.renderer.dispose()
  }
}
