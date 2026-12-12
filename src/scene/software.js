import { windows } from '../sky'
import { cabVertex } from '../cab.js'
import { carFrame, articulatedShader, project } from './articulation.js'
import {
  BufferGeometry,
  BufferAttribute,
  CylinderGeometry,
  SphereGeometry,
  Mesh,
  DynamicDrawUsage,
  Frustum,
  Matrix4,
} from 'three'

// SwiftShader is sensitive to the number of instances, even of very small
// shapes. Flatten the static transforms and texture coordinates into a set of
// mesh buffers shared by material, and bend the stationary geometry once.
// Only trains are transformed each frame. No assets or scenes are replaced.
const rods = {
  rod: new CylinderGeometry(0.5, 0.5, 1, 7),
  disk: new CylinderGeometry(0.5, 0.5, 1, 16),
  dot: new SphereGeometry(0.5, 6, 4),
}
export const packedVertex = `
  ${articulatedShader}
  attribute vec4 surface;
  attribute vec4 frameData;
  attribute vec3 shade;
  uniform highp sampler2D track;
  uniform float distanceAlong, door, doorSide, power;
  uniform float halfWidth;
  ${cabVertex}
  varying vec3 coord, n, viewDir, tint;
  varying vec2 texUV,across;
  flat varying vec3 properties;
  vec4 frame(int i){return texelFetch(track,ivec2(i%256,i/256),0);}
  void main(){
    vec3 p=position;
    vec3 world=p;
    n=normal;
    across=frameData.zw;
    bool train=surface.z>2.5&&surface.z<7.5;
    if(train){
      int slot=int(max(0.,surface.z-4.));
      float local=p.z;
      if(slot>0){
        vec4 v=visitors[slot-1];
        if(surface.w> -1.5&&p.x*v.w>0.)local+=surface.w*abs(v.w);
        p.x=v.y+v.z*p.x;
        p.z=v.z*local-v.x;
        n.xz*=v.z;
      } else if(surface.w>1.5){
        animatePanel(p,n,surface.w);
        local=p.z;
        p.z-=distanceAlong;
      }else{
        if(surface.w> -1.5&&p.x*doorSide>0.)local+=surface.w*door;
        p.z=local-distanceAlong;
      }
      vec4 f=surface.w< -1.5?jointPose(local,slot):carPose(frameData.x,local,slot);
      across=normalize(f.zw);
      world=vec3(f.x+p.x*across.x,p.y,f.y+p.x*across.y);
    }else{
      p.xz=frameData.xy;
    }
    vec3 d=cameraPosition-world;
    viewDir=vec3(dot(d.xz,across),d.y,dot(d.xz,vec2(-across.y,across.x)));
    coord=surface.z>7.5?world:vec3(p.xy,p.z+distanceAlong);
    properties=surface.z>7.5?vec3(surface.xy,2.):surface.xyz;
    tint=shade;
    #ifdef TIMBER
      texUV=vec2((coord.z-distanceAlong)/2.54,coord.x*.52+coord.y*.632);
    #else
      texUV=uv;
    #endif
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(-d),1.);
  }
`

export function flatten(batch, shapes) {
  const track = batch.view.uniforms.track.value.image.data
  const groups = new Map()
  for (const part of batch.items.values()) {
    let g = groups.get(part.image)
    if (!g) groups.set(part.image, (g = { parts: [], verts: 0, indices: 0, objects: 0 }))
    const geo = rods[part.shape] || shapes[part.shape]
    const verts = geo.attributes.position.count
    const count = part.matrices.length
    g.parts.push([part, geo])
    g.verts += count * verts
    g.indices += count * (geo.index?.count ?? verts)
    g.objects += count
  }
  const t = [0, 0, 1, 0]
  for (const [image, group] of groups) {
    const geo = new BufferGeometry()
    const array = (name, size) => {
      const data = new Float32Array(group.verts * size)
      geo.setAttribute(name, new BufferAttribute(data, size))
      return data
    }
    const pos = array('position', 3),
      normal = array('normal', 3),
      uv = array('uv', 2)
    const tint = array('shade', 3),
      surface = array('surface', 4),
      frame = array('frameData', 4)
    const bounds = new Float32Array(7 * group.objects)
    const Index = group.verts > 65534 ? Uint32Array : Uint16Array
    const indices = new Index(group.indices)
    let n = 0,
      offset = 0,
      entry = 0
    for (const [{ matrices, colors, props, shape }, base] of group.parts) {
      const { attributes } = base,
        src = attributes.position.array
      const nm = attributes.normal.array,
        st = attributes.uv.array
      const map = base.index?.array
      const count = attributes.position.count,
        triangles = map?.length ?? count
      for (let i = 0; i < matrices.length; i++) {
        const m = matrices[i].elements
        const px = m[12],
          py = m[13],
          pz = m[14]
        const sx = m[0] * m[0] + m[1] * m[1] + m[2] * m[2]
        const sy = m[4] * m[4] + m[5] * m[5] + m[6] * m[6]
        const sz = m[8] * m[8] + m[9] * m[9] + m[10] * m[10]
        const k = i * 4,
          c = colors[i],
          g = props[k + 2],
          still = g < 2.5
        if (still) project(track, px, pz, t)
        bounds[entry++] = still ? t[0] : px
        bounds[entry++] = py
        bounds[entry++] = still ? t[1] : pz
        bounds[entry++] =
          Math.sqrt(sx + sy + sz) * (shape === 'triangle' ? 1 : 0.545) + Math.abs(props[k + 3])
        bounds[entry++] = g
        bounds[entry++] = offset
        bounds[entry++] = triangles
        for (let j = 0; j < triangles; j++) indices[offset++] = n + (map ? map[j] : j)
        const red = (c >> 16) / 255,
          green = ((c >> 8) & 255) / 255,
          blue = (c & 255) / 255
        let scaleU = 1,
          scaleV = 1,
          steel = false
        if (g > 7.5 && image.startsWith('block')) {
          scaleU = Math.max(1, Math.round(Math.sqrt(sx) / 13))
          scaleV = Math.max(0.28, Math.sqrt(sy) / 13.1)
        } else if (image === 'mat1') {
          scaleV = Math.max(1, Math.sqrt(sy) / 1.17)
          scaleU = Math.max(1, Math.round(Math.sqrt(Math.max(sz, sx)) / 0.994))
        } else if (image === 'skin2' || image === 'blueFloor')
          scaleV = Math.max(1, Math.round(Math.sqrt(sz) / 2.9))
        else if ((image === 'skin3' || image === 'mat3') && sz > 9.61) steel = true
        const repeat = steel ? Math.max(1, Math.round(Math.sqrt(sz) / 2)) : 1
        for (let v = 0; v < count; v++, n++) {
          const j = v * 3,
            p = n * 3,
            q = n * 4
          const x = src[j],
            y = src[j + 1],
            z = src[j + 2]
          const a = px + x * m[0] + y * m[4] + z * m[8],
            b = py + x * m[1] + y * m[5] + z * m[9],
            d = pz + x * m[2] + y * m[6] + z * m[10]
          if (still) project(track, a, d, t)
          pos[p] = still ? t[0] : a
          pos[p + 1] = b
          pos[p + 2] = still ? t[1] : d
          frame[q] = still ? a : pz
          frame[q + 1] = d
          frame[q + 2] = still ? t[2] : 1
          frame[q + 3] = still ? t[3] : 0
          const ax = nm[j] / sx,
            ay = nm[j + 1] / sy,
            az = nm[j + 2] / sz
          const nx = ax * m[0] + ay * m[4] + az * m[8]
          const ny = ax * m[1] + ay * m[5] + az * m[9]
          const nz = ax * m[2] + ay * m[6] + az * m[10]
          const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
          normal[p] = nx * l
          normal[p + 1] = ny * l
          normal[p + 2] = nz * l
          uv[2 * n] = st[v * 2] * (steel && Math.abs(nm[j]) > 0.9 ? repeat : scaleU)
          uv[2 * n + 1] = st[v * 2 + 1] * (steel && Math.abs(nm[j + 1]) > 0.99 ? repeat : scaleV)
          tint[p] = red
          tint[p + 1] = green
          tint[p + 2] = blue
          surface[q] = props[k]
          surface[q + 1] = props[k + 1]
          surface[q + 2] = g
          surface[q + 3] = props[k + 3]
        }
      }
    }
    geo.setIndex(new BufferAttribute(indices.slice(), 1).setUsage(DynamicDrawUsage))
    const mesh = new Mesh(geo, batch.view.mat(image))
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.stream = { bounds, indices, main: mesh.material, running: batch.view.motionMaterial(image) }
    batch.meshes.push(mesh)
    batch.view.scene.add(mesh)
  }
  batch.items.clear()
}

export class Visibility {
  constructor() {
    this.viewport = new Matrix4()
    this.frustum = new Frustum()
    this.sample = [0, 0, 0, 0]
  }
  prepare(view) {
    const { camera, uniforms } = view
    camera.updateMatrixWorld()
    this.viewport.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.viewport)
    this.frames = uniforms.carriage.value
    this.spec = view.sim.spec
    this.contacts = view.sim.contacts
    this.trains = [
      null,
      ...uniforms.visitors.value.map((_, i) => this.contacts.find((t) => t.slot === i + 1)),
    ]
    this.eye = camera.position
    this.skip = view.renderer.getPixelRatio() < 0.7 ? 0.00245 : 0.00083
  }
  select(batch, fast) {
    if (!batch) return
    const { frames, eye, sample: t } = this
    const planes = this.frustum.planes
    for (const mesh of batch.meshes) {
      if (!mesh.visible || !mesh.stream) continue
      const { bounds: b, indices: src, main, running } = mesh.stream
      mesh.material = fast ? running : main
      const buffer = mesh.geometry.index
      let n = 0
      for (let i = 0; i < b.length; i += 7) {
        let x = b[i],
          y = b[i + 1],
          z = b[i + 2]
        const r = b[i + 3],
          group = b[i + 4]
        if (group > 2.5 && group < 7.5) {
          const slot = Math.max(0, group - 4)
          const contact = this.trains[slot]
          if (slot > 0 && !contact) continue
          const reverse = contact?.reverse ?? false
          if (contact) x = contact.lane + (reverse ? -x : x)
          carFrame(frames, contact?.spec ?? this.spec, z, t, reverse, slot)
          z = t[1] + x * t[3]
          x = t[0] + x * t[2]
        }
        const dx = x - eye.x,
          dy = y - eye.y,
          dz = z - eye.z
        if ((r + 0.022) ** 2 < (dx * dx + dy * dy + dz * dz) * this.skip * this.skip) continue
        let keep = true
        for (let k = 0; k < 6; k++) {
          const p = planes[k],
            v = p.normal
          if (v.x * x + v.y * y + v.z * z + p.constant < -r) {
            keep = false
            break
          }
        }
        if (!keep) continue
        const from = b[i + 5],
          end = from + b[i + 6]
        for (let j = from; j < end; j++) buffer.array[n++] = src[j]
      }
      mesh.geometry.setDrawRange(0, n)
      if (n) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, n)
        buffer.needsUpdate = true
      }
    }
  }
}

// During movement on CPU renderers evaluate irradiance and fog at the
// vertices. Surface colour, highlights and textures stay per pixel.
export const motionVertex = packedVertex
  .replace(
    'void main(){',
    `
  varying vec3 ambient,air;
  varying float transmittance;
  uniform float platformSide,platformEdge,platform,daylight;
  uniform vec3 sunAxis,skyMix;
  uniform float sunlight;
  float mband(float v,float r){return max(0.,1.-abs(v)/r);}
  void main(){`,
  )
  .replace(
    'tint=shade;',
    `
    float z=coord.z, x=coord.x,y=coord.y;
    float station=train ? platform:step(.5,properties.z);
    float outdoor=train ? daylight:step(1.5,properties.z);
    float pool=mband(mod(z-distanceAlong+8.,16.)-8.,4.61);
    float hemi=.48+.52*n.y;
    float acrossLight=mband(x-(platformEdge+.735)*platformSide,4.87);
    bool inside=properties.z==3.;
    if(inside){
      float amount=.55+.5*hemi+.081*mband(x,1.25);
      if(y<1.48)amount*=.47;
      if(properties.x>.75)amount*=.39;
      if(properties.y<-.5)amount*=1.01-.28*mband(y-1.66,.174)*mband(abs(x)-halfWidth+.206,.26);
      if(z<1.55)amount*=.42+.32*station+.81*switchState[2];
      else amount*=.14+.86*switchState[4];
      ambient=vec3(.931,.979,1.)*amount;
    }else{
      vec3 tube=vec3(.086,.154,.212)*(.211+.79*pool);
      vec3 stop=(.21+.29*hemi+.34*max(0.,n.y)+.24*acrossLight)*vec3(.854,.942,1.);
      if(train)stop+=.075;
      float beam=mband(x,3.9+.044*abs(z))*mband(y-1.5,3.184)*mband(z+6.,22.7)*smoothstep(-1.,1.,-z);
      ambient=mix(tube,stop,station)+vec3(1.,.74,.41)*beam*(.28+.94*switchState[1]);
      if(outdoor>.5){
        float facing=max(0.,dot(n,sunAxis));
        ambient=mix(vec3(.026,.036,.067),vec3(.251,.382,.487),skyMix.x)*(.81+.44*hemi);
        ambient+=mix(vec3(1.34,1.204,1.04),vec3(2.129,1.103,.453),skyMix.y)*facing*sunlight;
        ambient+=stop*station*(.13+skyMix.z*max(.08,acrossLight));
      }
      if(y<1.041)ambient*=.56;
    }
    tint=shade;
    air=outdoor>.5?mix(vec3(.013,.025,.062),vec3(.445,.537,.667),skyMix.x)+vec3(.165,.04,.012)*skyMix.y:mix(vec3(.007,.015,.026),vec3(.06,.086,.124),station);
    transmittance=exp2(-length(d)*(inside?.012:outdoor>.5?.00414:.027-.007*station));
`,
  )

export const motionFragment = `
  ${windows}
  uniform vec3 skyMix;
  uniform float switchState[8];
  uniform float doorOpen,doorSide,door;
  varying vec3 coord;
  varying vec3 ambient,air,n,viewDir,tint;
  varying vec2 texUV;
  varying float transmittance;
  flat varying vec3 properties;
  uniform sampler2D image;
  void main(){
    #ifdef HALO
      float r=length(texUV-.5)*2.;
      gl_FragColor=vec4(tint*max(0.,1.-r),max(0.,1.-r)*.56);
      return;
    #else
    vec3 base=tint;
    #ifdef FOLIAGE
      vec4 leaves=texture2D(image,texUV);
      if(leaves.a<.36)discard;
      base*=leaves.rgb*1.78;
    #elif defined(PAINT)
      base*=texture2D(image,texUV).rgb;
    #endif
    vec3 V=normalize(viewDir);
    float nv=dot(n,V);
    float r=2.*n.y*nv-V.y;
    float fres=1.-abs(nv);
    float env= .025+.163*max(0.,1.-abs(r-.23)*12.)+.16*max(0.,1.-abs(r-.47)*6.);
    float shine=env+.124*fres*fres;
    #ifdef GLASS
      vec3 glass=vec3(.685,.836,1.)*(.216+.911*shine);
      gl_FragColor=vec4(glass,clamp(.154+properties.x*.36+.34*fres*fres,.14,.66));
      return;
    #endif
    vec3 c=base*base;
    float emit=properties.y;
    if(properties.z==3.&&properties.x>.76)shine+=.38*max(.0,1.-abs(r-.587)*4.2)+.21*max(.0,1.-abs(r+.07)*10.);
    vec3 col=c*ambient+vec3(.701,.84,.972)*shine*properties.x;
    #ifdef FACADES
      col+=skyMix.z*roomLights(coord,base,texUV);
    #endif
    if(emit>.001)col=mix(col,c*(emit>=1.?3.1:1.07),min(emit,1.));
    if(properties.z==3.){
      if(emit< -10.5)col=door>.016 && coord.x*doorSide>0.?mix(vec3(1.72,.061,.017),vec3(.043,1.711,.473),doorOpen):vec3(.106);
      else if(emit< -2.5)col=c*(.05+1.71*switchState[clamp(int(-emit)-3,0,7)]);
      if(coord.z<1.4&&emit>.4&&coord.y<3.)col*=.19+.81*switchState[0];
      if(coord.z>1.4&&emit>1.1)col*=.04+.96*switchState[4];
    }
    col=mix(air,col,transmittance);
    col=max(vec3(.0011),col*.813+vec3(-.003,.001,.006));
    col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
    gl_FragColor=vec4(sqrt(col)*1.01+.021,1.);
    #endif
  }`
