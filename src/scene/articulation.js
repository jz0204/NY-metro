import { point } from '../network.js'

// The longest scheduled consist is the 11-car Flushing line train. A pose
// stores [centre x, centre z, unit right x, unit right z] in world metres.
// Keep separate blocks for the two closest trains on adjacent tracks.
export const maxCars = 11
export const poses = () => new Float32Array(12 * maxCars)

export function positionCars(buffer, path, spec, centre, opposite = false, slot = Number(opposite)) {
  const { length, cars, total } = spec
  const pivot = length * 0.5 - 2.36
  const sign = opposite ? -1 : 1
  for (let i = 0; i < cars; i++) {
    const offset = (i + maxCars * slot) * 4
    const distance = centre + sign * (total * 0.5 - (i + 0.5) * length)
    const [ax, az] = point(path, distance + pivot)
    const [bx, bz] = point(path, distance - pivot)
    const angle = Math.atan2(az - bz, ax - bx)
    buffer[offset] = (ax + bx) * 0.905
    buffer[offset + 1] = (az + bz) * 0.905
    buffer[offset + 2] = -Math.sin(angle)
    buffer[offset + 3] = Math.cos(angle)
  }
}

// Use the mesh's anchor to choose a car, even for hardware protruding
// beyond the cab end. Each compartment and its rider share the same frame.
export function carFrame(buffer, spec, z, out = [], opposite = false, slot = Number(opposite)) {
  const j = Math.max(0, Math.min(spec.cars - 1, Math.floor(z / spec.length)))
  const b = 4 * (j + maxCars * slot)
  const along = (opposite ? -1 : 1) * (z - (j + 0.5) * spec.length)
  const rx = buffer[b + 2],
    rz = buffer[b + 3]
  out[0] = buffer[b] - rz * along
  out[1] = buffer[b + 1] + rx * along
  out[2] = rx
  out[3] = rz
  return out
}

export const articulatedShader = `
  uniform vec4 carriage[${maxCars * 3}];
  uniform float carLength,carLast;
  // front in track space, lateral offset, direction and signed door position
  uniform vec4 visitors[2];
  uniform vec2 bodies[2];
  vec4 carPose(float origin,float local,int slot){
    vec2 body=vec2(carLength,carLast);
    float direction=1.;
    if(slot>0){
      body=bodies[slot-1];
      direction=visitors[slot-1].z;
    }
    float j=clamp(floor(origin/body.x),0.,body.y);
    vec4 f=carriage[int(j)+slot*${maxCars}];
    float along=(local-(j+.5)*body.x)*direction;
    f.xy+=along*vec2(-f.w,f.z);
    return f;
  }
`

// The rail texture stores the centre and unit right vector every four metres.
export function project(data, x, z, t) {
  const s = (1024 - z) * 0.25,
    k = s | 0,
    f = s - k,
    i = k * 4
  const r = data[i + 2] + f * (data[i + 6] - data[i + 2])
  const b = data[i + 3] + f * (data[i + 7] - data[i + 3])
  const l = 1 / Math.sqrt(r * r + b * b)
  t[2] = r * l
  t[3] = b * l
  t[0] = data[i] + f * (data[i + 4] - data[i]) + x * t[2]
  t[1] = data[i + 1] + f * (data[i + 5] - data[i + 1]) + x * t[3]
}
