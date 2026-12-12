import { ShapeUtils, Vector2 } from 'three'
import { brooklynBridge } from './eastRiver.js'
export const landscapes = ['towers', 'water', 'haze', 'landmark']

// Coordinates for the skyline are projected east/south metres. Culling uses
// the angular size from the current section, independent of the field of view.
// Detailed footprints in city.js replace the simplified prisms up close.
export function buildingsInSight(rows, x, z, low) {
  if (!rows) return []
  const nearby = []
  const range = low ? 8450 : 11000
  for (const row of rows) {
    const [a, b, w, d, , top] = row
    const dx = a - x,
      dz = b - z
    const r2 = dx * dx + dz * dz
    const reach = Math.min(range, top * (low ? 26 : 43) + 314)
    if (r2 > reach * reach || (r2 < 94 ** 2 && top < 140)) continue
    if (r2 > 2000 ** 2 && Math.max(w, d) ** 2 < r2 * (low ? 0.00001 : 0.0000015) && top < 260) continue
    nearby.push(row)
  }
  return nearby
}

// Shorelines are cut to tiles offline. Cache only the triangulated rings
// that have actually been visible along this trip, including holes for islands.
function banks(rings) {
  if (rings.mesh) return rings.mesh
  const polygons = rings.map((row) => {
    const points = []
    for (let i = 0; i < row.length; i += 2) points.push(new Vector2(row[i], row[i + 1]))
    return points
  })
  const cells = ShapeUtils.triangulateShape(polygons[0], polygons.slice(1))
  return (rings.mesh = { vertices: polygons.flat(), cells })
}
export function landscape(b, tiles, mx, my, ground) {
  const low = b.view.low
  const x = mx * 1.81,
    z = my * 1.81
  const blocks = buildingsInSight(tiles.towers, x, z, low)
  // Glass, limestone, brick and concrete. Chunky annexes and narrow spires
  // inherit the same material as the main facade when the source connects them.
  const colors = [0x638197, 0xb79682, 0x9e9484, 0x6d8590, 0x728799, 0x6e6772]
  const datum = Math.min(-0.64, ground)
  for (const [a, c, w, d, rotation, top, min, key] of blocks) {
    const h = top - min
    b.box(a, datum + min + h * 0.5, c, w, h, d, colors[key], key, 0, 'towers', 0, rotation * 0.01)
  }
  const water = tiles.water
  if (!water || ground > 0) return
  brooklynBridge(b, tiles.piers, x, z, datum)
  if (tiles.frontage) {
    const tx = Math.floor(x / 384),
      tz = Math.floor(z / 384)
    const limit = low ? 3 : 5
    for (let i = tx - limit; i <= tx + limit; i++)
      for (let j = tz - limit; j <= tz + limit; j++) {
        const cell = tiles.frontage[i + ',' + j]
        if (!cell) continue
        for (const [a, c, w, d, r, h, key] of cell) {
          const range2 = (a - x) ** 2 + (c - z) ** 2
          if (range2 < 150 ** 2 || range2 > (low ? 861 + h * 21 : 1240 + h * 27) ** 2) continue
          b.box(a, datum + h * 0.5, c, w, h, d, colors[key], key, 0, 'towers', 0, r * 0.01)
        }
      }
  }
  b.add('plane', x, datum - 0.37, z, 19942, 19942, 1, 0x475056, 0.07, 0, 'haze', -Math.PI / 2)
  const range = low ? 2 : 3
  const cx = Math.floor(mx / 512),
    cy = Math.floor(my / 512)
  for (let i = cx - range; i <= cx + range; i++)
    for (let j = cy - range; j <= cy + range; j++) {
      const polys = water[i + ',' + j]
      if (!polys) continue
      for (const rings of polys) {
        const { vertices: pt, cells } = banks(rings)
        for (const [i, j, k] of cells) b.roof(pt[i], pt[j], pt[k], datum + 0.022, 0x395062, 'water')
      }
    }
}

export const backdrop = `
 varying vec3 coord, n, viewDir, tint;
 flat varying vec3 properties;
 uniform vec3 sunAxis,skyMix;
 uniform float time,sunlight;
 float hash(vec2 p) {
   vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 p) {
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
 }
 void main(){
   float dist=length(viewDir);
   vec3 V=viewDir/max(dist,.001);
   float day=skyMix.x,dusk=skyMix.y,night=skyMix.z;
   float rimlight=pow(max(0.,dot(-V,sunAxis)),5.);
   vec3 sun=mix(vec3(1.157,1.031,.95),vec3(1.527,.754,.242),dusk);
   vec3 sky=mix(vec3(.016,.031,.067),vec3(.697,.814,.977),day);
   sky=mix(sky,vec3(1.138,.59,.351),dusk*(.534+.34*rimlight));
   sky+=sun*rimlight*.25*sunlight;
   vec3 rgb;
   #ifdef TOWERS
     float building=properties.x;
     vec3 N=normalize(n);
     float s=dot(sunAxis,N);
     float glass=step(.6,abs(building-1.41))*step(building,4.1);
     float facing=max(s,0.);
     float reflection=pow(max(0.,dot(sunAxis,reflect(-V,N))),49.);
     vec3 flatWall=tint*(.105+.045*N.y)*day+vec3(.004,.006,.012);
     flatWall+=tint*sun*facing*sunlight*.51;
     vec3 glazing=mix(vec3(.006,.013,.023),sky*.36,day)+sunlight*reflection*sun*.63;
     float factor=.21+glass*.51;
     float azimuth=dot(coord.xz,vec2(N.z,-N.x));
     vec2 pl=vec2(azimuth/(glass>.5?1.55:2.73),coord.y/(glass>.5?3.81:3.15));
     float level=dot(coord.xz,N.xz);
     vec2 id=floor(pl);
     vec2 uv=abs(fract(pl)-.5);
     float rng=hash(id+floor(level*.5)+building);
     float floorUse=hash(vec2(id.y,floor(level*.5)));
     vec2 pixel=clamp(fwidth(pl)*.38,.01,.35);
     vec2 opening=1.-smoothstep(vec2(.35,.292)-pixel,vec2(.35,.292)+pixel,uv);
     float panel=opening.x*opening.y;
     float fade=smoothstep(.45,1.98,pixel.x*2.+fwidth(pl.y));
     float radiance=step(.75,rng)*(.13+.38*floorUse)*(.34+.66*step(.61,floorUse));
     vec3 lamp=mix(vec3(.664,.914,1.28),vec3(1.52,.885,.39),step(.39,rng+floorUse-.71));
     vec3 facade=mix(flatWall,glazing,mix(panel,factor,fade)*(.48+.43*glass));
     facade+=night*lamp*mix(panel*radiance,.016+.043*floorUse,fade);
     rgb=abs(N.y)>.5?flatWall:facade;
     rgb*=.791+.209*smoothstep(3.,95.,coord.y);
     float air=exp(-dist*(.000252+.000081*dusk));
     rgb=mix(sky,rgb,air);
   #elif defined(LANDMARK)
     vec3 N=normalize(n);
     float direct=max(0.,dot(N,sunAxis));
     float brick=.948+.127*hash(floor(vec2(coord.x*.7+coord.z*.72,coord.y)));
     rgb=tint*brick*(vec3(.008,.014,.029)+day*vec3(.214,.259,.337)+sun*sunlight*direct*.644);
     rgb+=tint*properties.y*(.47+night*3.1);
     rgb=mix(sky,rgb,exp(-.000398*dist));
   #elif defined(WATER)
     vec2 uv=coord.xz*vec2(.142,.521);
     vec2 phase=vec2(time*.37,-time*.69);
     float swell=noise(uv+phase*.27);
     float ripple=noise(uv*vec2(3.8,2.64)+phase*1.27);
     float ripple2=noise(uv*vec2(8.6,5.34)-phase*2.29);
     float slope=.42*swell+.37*ripple+.21*ripple2-.5;
     vec3 N=normalize(vec3(.049*(ripple-.5)+.091*slope,1.,.16*slope));
     vec3 R=reflect(-V,N);
     float f=pow(1.-max(0.,dot(N,V)),4.);
     float sunDot=max(0.,dot(R,sunAxis));
     float glint=pow(sunDot,2630.)*7.81+.45*pow(sunDot,85.);
     vec3 deep=mix(vec3(.002,.005,.009),vec3(.026,.069,.089),day);
     rgb=mix(deep,sky*(.65+.19*slope),.086+.57*f);
     rgb+=sun*glint*sunlight*(.47+.79*ripple);
     rgb*=.85+.36*ripple+.29*slope;
     float windows=step(.79,hash(vec2(floor(atan(V.x,V.z)*157.),0.)));
     rgb+=vec3(.25,.114,.029)*windows*night*f*smoothstep(.06,.236,slope);
     rgb=mix(sky,rgb,exp(-.000373*dist));
   #else
     float parcel=noise(coord.xz*.013)+.43*noise(coord.xz*.112);
     vec3 pavement=mix(vec3(.058,.069,.073),vec3(.144,.122,.081),parcel*.53);
     vec3 street=mix(vec3(.006,.008,.015),pavement,day);
     rgb=mix(sky,street,exp(-.00049*dist));
   #endif
   gl_FragColor=vec4(rgb,.009);
 }`
