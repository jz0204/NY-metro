import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PersonRig, boneFloats, unpackRiders } from '../riders.js'
import { asset } from '../assets.js'

const limit = 48
const axes = `
  attribute vec4 origin,localPose,details;
  uniform float mirrorSide;
  varying vec3 direct;
  vec4 basis(){
    if(abs(mirrorSide)>.5)return vec4(localPose.xy,cos(localPose.z),-sin(localPose.z));
    return origin;
  }
  vec3 facing(vec2 r,vec3 v){return vec3(r.x*v.x-r.y*v.z,v.y,r.y*v.x+r.x*v.z);}
  vec4 viewPoint(vec4 f,vec3 p){
    if(abs(mirrorSide)>.5&&details.z<.5)return vec4(0.,0.,2.,1.);
    direct=(cameraPosition-vec3(f.x,details.x,f.y))-facing(f.zw,p);
    return projectionMatrix*vec4(mat3(viewMatrix)*-direct,1.);
  }
`
const vertex = `
  ${axes}
  attribute vec4 normalShade, jointsPart;
  attribute vec2 blend;
  uniform highp sampler2D poses;
  varying vec3 N;
  varying vec2 tex;
  varying vec4 kind;
  varying float variation;
  mat4 limb(float idx) {
    ivec2 q=ivec2(int(idx)*4,int(details.y));
    return mat4(texelFetch(poses,q,0),texelFetch(poses,q+ivec2(1,0),0),texelFetch(poses,q+ivec2(2,0),0),texelFetch(poses,q+ivec2(3,0),0));
  }
  void main(){
    mat4 skin=limb(jointsPart.x)*blend.x+limb(jointsPart.y)*blend.y+limb(jointsPart.z)*(1.-blend.x-blend.y);
    vec3 model=position/14000.;
    vec3 p=(skin*vec4(model,1.)).xyz;
    vec4 f=basis();
    N=facing(f.zw,mat3(skin)*normalShade.xyz);
    tex=uv;
    kind=vec4(jointsPart.w,details.z,normalShade.w,p.y);
    variation=details.w;
    gl_Position=viewPoint(f,p);
  }
`
const fragment = `
  uniform vec3 skyMix,sunAxis;
  uniform float sunlight,daylight,switchState[8];
  uniform sampler2D clothes;
  varying vec3 direct,N;
  varying vec2 tex;
  varying vec4 kind;
  varying float variation;
  vec3 colorway(float seed){
    if(seed<.15)return vec3(1.03,.96,.97);
    if(seed<.3)return vec3(.46,.53,.65);
    if(seed<.45)return vec3(.73,1.15,1.57);
    if(seed<.59)return vec3(1.72,.62,.51);
    if(seed<.74)return vec3(1.53,1.16,.66);
    if(seed<.86)return vec3(.61,1.08,.93);
    return vec3(1.11,.81,1.38);
  }
  void main(){
    vec4 diffuse=texture2D(clothes,tex);
    if(diffuse.a<.324)discard;
    vec3 base=diffuse.rgb;
    float mat=kind.x;
    bool skin=mat<.5;
    bool face=mat>4.5;
    bool train=kind.y>.5;
    if(mat>.5&&mat<1.5){
       vec3 grey=vec3(dot(base,vec3(.25,.56,.19)));
       base=mix(base,grey,.31)*colorway(variation);
    }
    if(mat>1.5&&mat<2.5)base*=mix(.74,1.18,variation);
    if(mat>3.5&&mat<4.5)base*=.43+.64*variation;
    if(mat>5.5)base*=.24;
    vec3 V=normalize(direct);
    vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
    vec3 key=normalize(vec3(-.39,.88,.27));
    float wrap=skin?.39:.21;
    float bright=clamp((dot(n,key)+wrap)/(1.+wrap),0.,1.);
    float rim=pow(1.-abs(dot(n,V)),3.);
    float visibility=kind.z;
    vec3 light=vec3(.379,.421,.472)*(.664+.33*n.y)+vec3(.86,.903,.981)*bright;
    if(!train)light*=.742;
    float openAir=train?.05*daylight:daylight;
    float sun=max(0.,dot(n,sunAxis));
    vec3 ambient=vec3(.425,.514,.628)*(.74+.38*n.y);
    vec3 daylightSky=(ambient*skyMix.x+vec3(.24,.235,.31)*skyMix.y)+vec3(.94,.821,.68)*sun*sunlight;
    light=mix(light,light*.28+daylightSky,openAir*.87);
    if(train)light*=.092+.908*switchState[4];
    if(skin){
      base*=vec3(1.21,1.041,.905);
      light+=light*vec3(.074,.012,.004)*(1.-bright);
    }
    vec3 rgb=base*light;
    vec3 H=normalize(V+key);
    float highlight=pow(max(dot(n,H),0.),skin?23.:32.);
    float shininess=skin?.044:mat>4.5?.067:mat>2.5?.021:.009;
    rgb+=(highlight*shininess+rim*.023)*light;
    rgb*=mix(.209,1.,pow(visibility,1.22))*mix(.56,1.,smoothstep(.01,.81,kind.w));
    if(skin||face)rgb*=1.096;
    float dist=max(0.,length(direct)-.6);
    float air=exp(-dist*(train?.009:daylight>.5?.003:.014));
    vec3 haze=mix(vec3(.058,.094,.116),mix(vec3(.014,.022,.056),vec3(.45,.543,.66),skyMix.x),openAir);
    gl_FragColor=vec4(mix(haze,rgb,air),.012);
  }
`
const contactVertex = `
  ${axes}
  varying vec2 floorUV;
  void main(){
    floorUV=position.xy*2.;
    float along=mix(.047,.445,localPose.w);
    gl_Position=viewPoint(basis(),vec3(position.x*1.046,.012,position.y*1.16+along));
  }
`
const contactFragment = `
  varying vec2 floorUV;
  void main(){
    vec2 uv=floorUV;
    float shade=max(0.,1.-dot(uv,uv));
    float legs=length(vec2(abs(uv.x)-.223,uv.y));
    float f=max(0.,1.-3.*legs);
    gl_FragColor=vec4(.001,.002,.004,.43*shade*shade+.399*f);
  }
`
const phoneVertex = `
  ${axes}
  attribute vec3 handset;
  varying vec3 mobile;
  varying float seed;
  void main(){
    mobile=position;
    seed=details.w;
    vec3 p=position;
    p.yz=mat2(.752,.659,-.659,.752)*p.yz;
    gl_Position=viewPoint(basis(),handset+p);
  }
`
const phoneFragment = `
  varying vec3 mobile;
  varying float seed;
  uniform float time;
  void main(){
    vec2 st=mobile.xy/vec2(.0354,.0735);
    vec3 back=mix(vec3(.019,.026,.044),vec3(.196,.079,.031),smoothstep(.62,.64,seed));
    vec3 rgb=back;
    if(mobile.z<-.0047&&max(abs(st.x),abs(st.y))<1.){
      vec2 pos=.5+.5*st;
      float scroll=floor((time+seed)*.45)*.173+smoothstep(.63,.86,fract((time+seed)*.45))*.173;
      float y=fract(pos.y*4.03-scroll);
      float white=step(.235,seed);
      rgb=mix(vec3(.02,.03,.051),vec3(.615,.672,.743),white);
      if(y>.84&&pos.x<.68)rgb=vec3(.093,.26,.51);
      if(y>.145&&y<.675&&fract(y*5.71)<.373&&pos.x<.883)rgb=mix(vec3(.521),vec3(.083),white);
      if(pos.y>.89)rgb=mix(vec3(.051,.192,.641),vec3(.41,.101,.198),step(.625,seed));
      if(pos.y>.97&&abs(st.x)<.272)rgb=vec3(.001);
      if(pos.y<.128)rgb=vec3(.781,.853,.891);
    }else if(mobile.z>.0048){
      for(int i=0;i<2;i++){
        float l=length(mobile.xy-vec2(.022,.061-float(i)*.013));
        if(l<.007)rgb=vec3(.002,.004,.012)+vec3(.083,.086,.105)*smoothstep(.004,.006,l);
      }
    }
    gl_FragColor=vec4(rgb,.024);
  }
`

let loaded
async function payload() {
  const response = await fetch(asset('/commuters.gz'))
  if (!response.ok) throw Error('Commuter mesh unavailable')
  const bytes = await response.arrayBuffer()
  if (new Uint8Array(bytes)[0] !== 31) return unpackRiders(bytes)
  return unpackRiders(
    await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  )
}

function create(view, material, data, detail) {
  const g = new T.InstancedBufferGeometry()
  if (data) {
    g.setAttribute('position', new T.BufferAttribute(data.position, 3))
    g.setAttribute('normalShade', new T.BufferAttribute(data.normalShade, 4, true))
    g.setAttribute('jointsPart', new T.BufferAttribute(data.jointsPart, 4))
    g.setAttribute('blend', new T.BufferAttribute(data.weight, 2, true))
    g.setAttribute('uv', new T.BufferAttribute(data.uv, 2, true))
    g.setIndex(new T.BufferAttribute(data.indices[detail], 1))
  } else {
    const floor =
      detail === 'phone' ? new RoundedBoxGeometry(0.078, 0.155, 0.011, 2, 0.006) : new T.PlaneGeometry()
    g.setAttribute('position', floor.getAttribute('position'))
    if (floor.index) g.setIndex(floor.index)
    if (detail === 'phone')
      g.setAttribute(
        'handset',
        new T.InstancedBufferAttribute(new Float32Array(3 * limit), 3).setUsage(T.DynamicDrawUsage),
      )
    floor.dispose()
  }
  const mesh = new T.Mesh(g, material)
  for (const name of ['origin', 'details', 'localPose']) {
    const attribute = new T.InstancedBufferAttribute(new Float32Array(4 * limit), 4)
    attribute.setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, attribute)
  }
  g.instanceCount = 0
  mesh.layers.enable(1)
  mesh.visible = false
  mesh.frustumCulled = false
  view.scene.add(mesh)
  return mesh
}

function upload(mesh, index, a) {
  const g = mesh.geometry,
    i = g.instanceCount++
  const { origin, details, localPose } = g.attributes
  origin.setXYZW(i, a.wx, a.wz, a.rx, a.rz)
  details.setXYZW(i, a.y, index, +a.inside, a.seed)
  localPose.setXYZW(i, a.x, a.z, a.yaw, a.sit)
}

export class People {
  constructor(view) {
    this.view = view
    this.meshes = []
    this.rigs = []
    this.palette = new Float32Array(limit * boneFloats)
    this.poses = new T.DataTexture(this.palette, boneFloats / 4, limit, T.RGBAFormat, T.FloatType)
    this.ready = this.load()
  }
  async load() {
    try {
      loaded ??= payload()
      const [data, image] = await Promise.all([
        loaded,
        this.view.loader.loadAsync(asset('/img/commuters.webp')),
      ])
      if (this.gone) {
        image.dispose()
        return
      }
      this.outfits = image
      image.colorSpace = T.SRGBColorSpace
      image.anisotropy = this.view.low ? 1 : 4
      const uniforms = { ...this.view.uniforms, clothes: { value: image }, poses: { value: this.poses } }
      this.material = new T.ShaderMaterial({
        uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        side: T.DoubleSide,
      })
      for (const record of data) {
        this.rigs.push(new PersonRig(record.joints))
        this.meshes.push(
          create(this.view, this.material, record, 0),
          create(this.view, this.material, record, 1),
        )
      }
      this.shadow = new T.ShaderMaterial({
        uniforms,
        vertexShader: contactVertex,
        fragmentShader: contactFragment,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      })
      this.floor = create(this.view, this.shadow)
      this.meshes.push(this.floor)
      this.phone = new T.ShaderMaterial({
        uniforms,
        vertexShader: phoneVertex,
        fragmentShader: phoneFragment,
      })
      this.device = create(this.view, this.phone, null, 'phone')
      this.meshes.push(this.device)
      this.view.dirty = true
    } catch (e) {
      loaded = undefined
      console.warn('Could not load commuters', e)
    }
  }
  place(list, time) {
    if (!this.floor) return
    for (const mesh of this.meshes) mesh.geometry.instanceCount = 0
    const v = this.view
    let n = 0
    for (const a of list) {
      if (n >= limit) break
      const coarse = a.range > (v.low ? 4.7 : 10.2)
      const model = a.model % this.rigs.length
      this.rigs[model].pose(a, time, this.palette, n * boneFloats)
      upload(this.meshes[model * 2 + +coarse], n, a)
      if (a.range < 17) upload(this.floor, n, a)
      if (a.read > 0.91 && a.range < 17) {
        const g = this.device.geometry
        const { x, y, z } = this.rigs[model].device
        g.attributes.handset.setXYZ(g.instanceCount, x, y, z)
        g.attributes.handset.needsUpdate = true
        upload(this.device, n, a)
      }
      n++
    }
    for (const mesh of this.meshes) {
      const g = mesh.geometry
      mesh.visible = g.instanceCount > 0
      if (mesh.visible) {
        for (const attr of ['origin', 'details', 'localPose']) g.attributes[attr].needsUpdate = true
      }
    }
    if (n) this.poses.needsUpdate = true
  }
  dispose() {
    this.gone = true
    for (const mesh of this.meshes) {
      this.view.scene.remove(mesh)
      mesh.geometry.dispose()
    }
    this.outfits?.dispose()
    this.poses.dispose()
    this.material?.dispose()
    this.shadow?.dispose()
    this.phone?.dispose()
  }
}
