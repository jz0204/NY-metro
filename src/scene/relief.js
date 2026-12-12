import * as T from 'three'
import { asset } from '../assets.js'

// A material gets one additional sampler only when it uses a scanned surface.
// Periods in metres, then the amplitude of the packed slopes and surface wear.
const surfaces = {
  mat2: ['slab', 3, 0.32, 0.52],
  mat1: ['slab', 2.38, 0.124, 0.26],
  mat0: ['casing', 1.88, 0.82, 0.69],
  mat3: ['steel', 2.5, 0.119, 0.277],
  skin3: ['steel', 2.5, 0.108, 0.239],
  skin1: ['steel', 1.31, 0.36, 0.69],
  skin0: ['rock', 2.25, 1.14, 0.68],
  skin2: ['slab', 2.91, 0.186, 0.41],
  blueFloor: ['slab', 2.91, 0.153, 0.38],
}

export function surfaceScan(view, image, defines) {
  if (view.low || !surfaces[image]) return {}
  const [name, period, strength, wear] = surfaces[image]
  const key = 'relief-' + name
  if (!view.images.has(key)) {
    const tex = view.loader.load(asset('/img/' + key + '.webp'), () => {
      view.dirty = true
    })
    tex.anisotropy = 6
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    view.images.set(key, tex)
  }
  defines.SCANNED = 1
  return { slopeMap: { value: view.images.get(key) }, scan: { value: new T.Vector3(period, strength, wear) } }
}

export const reliefShader = `
  #ifdef SCANNED
  uniform sampler2D slopeMap;
  uniform vec3 scan;
  // Project slopes in metric track or carriage coordinates. Short panels
  // must never squash the full grain of a 2.5 m capture into one bolt.
  float finishScan(inout vec3 normal,inout vec3 albedo,float distanceToEye){
    vec3 q=coord;
    if(properties.z<2.5)q.z-=distanceAlong;
    else if(properties.z>4.5){
      vec4 v=visitors[int(properties.z)-5];
      q.x=(q.x-v.y)*v.z;
      q.z=(q.z-distanceAlong+v.x)*v.z;
    }
    vec3 absN=abs(normal);
    vec3 u=absN.x>absN.y&&absN.x>absN.z?vec3(0.,0.,1.):vec3(1.,0.,0.);
    vec3 v=absN.y>absN.x&&absN.y>absN.z?vec3(0.,0.,-1.):vec3(0.,1.,0.);
    vec2 tex=vec2(dot(q,u),dot(q,v))/scan.x;
    vec3 noise=texture2D(slopeMap,tex).rgb-.5;
    float fade=1.-smoothstep(7.,28.,distanceToEye);
    vec3 bump=(u*noise.x+v*noise.y)*scan.y*fade;
    normal=normalize(normal+bump-normal*dot(normal,bump));
    float wear=noise.b*scan.z;
    albedo*=1.+.49*fade*wear;
    return wear*fade;
  }
  #endif
`
