import { point } from '../network.js'

// The longest scheduled consist is the 11-car Flushing line train. A pose
// stores [centre x, centre z, unit right x, unit right z] in world metres.
// Keep a separate block for the train travelling in the other direction.
export const maxCars = 11
export const poses = () => new Float32Array(8 * maxCars)

export function positionCars(buffer, path, spec, centre, opposite = false) {
  const { length, cars, total } = spec
  const pivot = length * 0.5 - 2.36
  const sign = opposite ? -1 : 1
  for (let i = 0; i < cars; i++) {
    const offset = (i + (opposite ? maxCars : 0)) * 4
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
export function carFrame(buffer, spec, z, out = [], opposite = false) {
  const j = Math.max(0, Math.min(spec.cars - 1, Math.floor(z / spec.length)))
  const b = 4 * (j + (opposite ? maxCars : 0))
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
  uniform vec4 carriage[${maxCars * 2}];
  uniform float carLength,carLast;
  vec4 carPose(float origin,float local,bool passing){
    float j=clamp(floor(origin/carLength),0.,carLast);
    vec4 f=carriage[int(j)+(passing?${maxCars}:0)];
    float along=(local-(j+.5)*carLength)*(passing?-1.:1.);
    f.xy+=along*vec2(-f.w,f.z);
    return f;
  }
`
