// Rig coordinates use metres, Y up and +Z forward. The model's handedness
// puts the person's anatomical left on positive X. Pivots belong to each
// fitted body. Share scratch matrices between instances of the same mesh.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { clamp } from './network.js'

export const jointCount = 20
export const boneFloats = jointCount * 16
const tau = Math.PI * 2
const mix = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)
const leftPalm = new Vector3(0.049, -0.056, 0.09)
const thumbEdge = new Vector3(-0.029, 0.032, 0.061)
function palmBasis(axis, edge, out) {
  const forward = axis.normalize()
  const across = edge.addScaledVector(forward, -edge.dot(forward)).normalize()
  normal.crossVectors(forward, across)
  return out.makeBasis(forward, across, normal)
}
const normal = new Vector3()
const grip = [1, -1].map((s) => {
  const axis = leftPalm.clone(),
    edge = thumbEdge.clone()
  axis.x *= s
  edge.x *= s
  return palmBasis(axis, edge, new Matrix4()).transpose()
})

export function unpackRiders(buffer) {
  const bytes = new DataView(buffer)
  const size = bytes.getUint32(0, true)
  const entries = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)))
  let at = 4 + size
  const take = (format, length) => {
    const view = new format(buffer, at, length)
    at += view.byteLength
    return view
  }
  const riders = entries.map(([n, full, coarse, joints]) => {
    if (n <= 0 || n > 65535 || joints.length !== jointCount || full % 3 || coarse % 3)
      throw Error('Invalid commuter layout')
    return {
      joints: joints.map((p) => new Vector3(...p).multiplyScalar(0.00001)),
      position: take(Int16Array, 3 * n),
      uv: take(Uint16Array, 2 * n),
      normalShade: take(Int8Array, 4 * n),
      jointsPart: take(Uint8Array, 4 * n),
      weight: take(Uint8Array, 2 * n),
      indices: [take(Uint16Array, full), take(Uint16Array, coarse)],
    }
  })
  if (at !== buffer.byteLength) throw Error('Unexpected commuter data')
  return riders
}

// Put the planted foot at a fixed position on the ground until toe-off.
// Each complete stride moves the body by 1.35 metres. During the recovery
// phase the foot swings through with clearance for the sole.
export function footfall(phase, out) {
  phase -= Math.floor(phase)
  const duty = 0.575
  if (phase <= duty) {
    out.x = 0
    out.y = (0.5 * duty - phase) * 1.35
    out.z = 0
  } else {
    const f = (phase - duty) / (1 - duty),
      wave = Math.sin(f * Math.PI)
    out.x = 0.105 * wave ** 1.42
    out.y = (ease(f) - 0.5) * duty * 1.35 - 0.047 * Math.sin(tau * f)
    out.z = 0.32 * wave * (1.36 - f)
  }
  return out
}

export class PersonRig {
  constructor(rest) {
    this.rest = rest
    this.hip = new Vector3().lerpVectors(rest[7], rest[13], 0.5)
    this.reach = rest[7].distanceTo(rest[8]) + rest[8].distanceTo(rest[9])
    this.bones = rest.map(() => new Matrix4())
    this.q = new Quaternion()
    this.rot = new Euler()
    this.device = new Vector3()
    this.handle = new Matrix4()
    for (const name of [
      'dir',
      'tip',
      'a',
      'b',
      'mid',
      'target',
      'bend',
      'u',
      'v',
      'hipAt',
      'delta',
      'step',
      'hand',
      'edge',
      'around',
      'axis',
    ])
      this[name] = new Vector3()
  }
  // Convert a world-space target for a joint to an inverse-bind transform.
  align(index, from, to) {
    const r = this.rest
    this.u.subVectors(r[index + 1], r[index]).normalize()
    this.v.subVectors(to, from).normalize()
    const q = this.q.setFromUnitVectors(this.u, this.v)
    const bone = this.bones[index].makeRotationFromQuaternion(q)
    bone.setPosition(this.delta.copy(r[index]).applyQuaternion(q).negate().add(from))
  }
  rotate(i, pivot, target, x, y, z) {
    const q = this.q.setFromEuler(this.rot.set(x, y, z, 'YXZ'))
    this.bones[i]
      .makeRotationFromQuaternion(q)
      .setPosition(this.delta.copy(pivot).applyQuaternion(q).negate().add(target))
  }
  // Two-link inverse kinematics: knees bend forward, elbows bend out and
  // back. Limit reach slightly short of full extension to avoid flips.
  limb(i, start, end, hint) {
    const r = this.rest
    const l1 = r[i].distanceTo(r[i + 1]),
      l2 = r[i + 1].distanceTo(r[i + 2])
    const axis = this.dir.subVectors(end, start)
    const dist = clamp(axis.length(), Math.abs(l1 - l2) + 0.00012, l1 + l2 - 0.000055)
    axis.normalize()
    const along = (dist * dist + l1 * l1 - l2 * l2) / (2 * dist)
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along))
    hint.addScaledVector(axis, -axis.dot(hint)).normalize()
    const middle = this.mid.copy(start).addScaledVector(axis, along).addScaledVector(hint, height)
    const tip = this.tip.copy(start).addScaledVector(axis, dist)
    this.align(i, start, middle)
    this.align(i + 1, middle, tip)
    return tip
  }
  fingers(base, side, angle, thumb) {
    const index = 16 + 2 * side
    for (let i = 0; i < 2; i++) {
      const source = this.rest[index + i]
      const dest = this.target.copy(source).applyMatrix4(base)
      // Curl the fingers toward the palm and give the thumb a separate
      // hinge. Both pivots follow the animated wrist.
      if (i === 0) this.axis.setFromMatrixColumn(this.handle, 0).normalize()
      else this.axis.setFromMatrixColumn(this.handle, 1).normalize()
      const motion = this.bones[index + i].makeRotationAxis(this.axis, (i ? angle : thumb) * (side ? -1 : 1))
      motion.multiply(base).setPosition(0, 0, 0)
      motion.setPosition(this.delta.copy(source).applyMatrix4(motion).negate().add(dest))
    }
  }
  pose(actor, time, output, offset = 0) {
    const r = this.rest
    const { seed = 0, sit = 0, walk = 0, travel = 0, look = 0 } = actor
    const t = time * 1.31 + seed * 59.57
    const breath = Math.sin(t * 1.41)
    const phase = travel / 1.35
    const sway = Math.sin(phase * tau - 0.07)
    const motion = walk * (1 - sit)
    const shift = mix(0.016 * Math.sin(t * 0.57), 0.028 * sway, motion) * (1 - sit)
    const swing = Math.cos(phase * tau)
    const hipHeight = mix(
      this.reach + r[9].y - 0.009 - motion * (0.059 + 0.031 * Math.cos(phase * tau * 2)),
      0.545,
      sit,
    )
    const hip = this.hipAt.set(shift, hipHeight, 0)
    const twist = 0.021 * Math.sin(t * 0.798) + 0.12 * motion * swing
    this.rotate(0, this.hip, hip, 0.018 + sit * 0.08, -twist * 0.51, shift * 0.17)
    const chest = this.target.copy(r[1]).applyMatrix4(this.bones[0])
    const lean = 0.006 + motion * 0.054 + sit * (0.111 + 0.057 * seed) + 0.007 * breath
    this.rotate(1, r[1], chest, lean, twist, -shift * 0.83)
    const reading = (actor.read ?? 0) * (1 - motion)
    const nod = 0.026 * Math.sin(t * 0.86) + 0.071 * centred(seed) + 0.036 * sit + 0.478 * reading
    const aside = Math.sin(t * 0.32) + 0.264 * Math.sin(t * 0.867)
    const glance = clamp(
      look + aside ** 3 * 0.201 * (1 - motion * 0.794) * (1 - reading * 0.926),
      -0.74,
      0.74,
    )
    const neck = this.target.copy(r[2]).applyMatrix4(this.bones[1])
    this.rotate(2, r[2], neck, lean * 0.38 + nod * 0.47, twist + glance * 0.48, -shift * 0.55)
    const head = this.target.copy(r[3]).applyMatrix4(this.bones[2])
    this.rotate(
      3,
      r[3],
      head,
      nod + lean * 0.18,
      twist * 0.51 + glance,
      -shift * 0.39 + 0.042 * Math.sin(t * 0.37),
    )
    const phone = this.device
    phone.set(
      shift * 0.38 + 0.014 * centred(seed),
      hipHeight + (r[4].y - r[7].y) * 0.653 + 0.023 * breath,
      0.408 + 0.014 * seed,
    )
    for (let side = 0; side < 2; side++) {
      const arm = 4 + 6 * side
      const leg = arm + 3
      const sign = side ? -1 : 1
      const step = footfall(phase + side * 0.5, this.step)
      const thigh = this.a.copy(r[leg]).applyMatrix4(this.bones[0])
      const ankle = this.b.set(
        sign * mix(0.122 - 0.04 * motion, 0.137, sit),
        r[leg + 2].y + motion * step.x,
        mix(centred(seed) * sign * 0.065 + step.y * motion, 0.436 + sign * 0.043 * centred(seed), sit),
      )
      const end = this.limb(leg, thigh, ankle, this.bend.set(0.071 * sign, 0, 1))
      this.rotate(leg + 2, r[leg + 2], end, step.z * motion, sign * (0.046 + 0.074 * (1 - motion)), 0)
      const shoulder = this.a.copy(r[arm]).applyMatrix4(this.bones[1])
      const length = r[arm].distanceTo(r[arm + 1]) + r[arm + 1].distanceTo(r[arm + 2])
      const swingAngle = motion * sign * swing * 0.355
      const wrist = this.b.set(
        mix(shoulder.x + sign * 0.068, sign * (0.137 + centred(seed) * 0.018), sit),
        mix(
          shoulder.y - length * (0.941 - 0.47 * swingAngle * swingAngle),
          hip.y + 0.085 + (this.reach - 0.8) * 0.66,
          sit,
        ),
        mix(0.102 + 0.009 * breath - swingAngle * length, 0.214 + sign * 0.037 * centred(seed), sit),
      )
      const reach = length / 0.54
      wrist.lerp(
        this.target
          .copy(phone)
          .add(this.delta.set(sign * 0.079 * reach, (-0.079 + sign * 0.016) * reach, -0.112 * reach)),
        reading,
      )
      this.limb(arm, shoulder, wrist, this.bend.set(sign * (0.339 - 0.217 * reading), -0.763 * reading, -1))
      const direction = this.hand.subVectors(this.tip, this.mid).normalize()
      direction.lerp(this.bend.set(-sign * 0.12, -0.985, 0.073), 0.736 * (1 - sit))
      direction.lerp(this.bend.set(-sign * 0.087, -0.122, 0.97), sit)
      direction.lerp(this.bend.set(-sign * 0.132, 0.398, 0.897), reading)
      this.edge
        .set(-sign * 0.37, 0.048, 0.92)
        .lerp(this.bend.set(-sign, -0.04, 0.08), sit)
        .lerp(this.bend.set(-sign * 0.31, 0.925, -0.313), reading)
      palmBasis(direction, this.edge, this.handle)
      const hand = this.bones[arm + 2].multiplyMatrices(this.handle, grip[side])
      hand.setPosition(
        this.delta
          .copy(r[arm + 2])
          .applyMatrix4(hand)
          .negate()
          .add(this.tip),
      )
      this.fingers(
        hand,
        side,
        mix(-0.152 + 0.095 * sit, -0.286, reading),
        mix(-0.05, 0.36 + Math.sin(4.3 * t + sign) * 0.116, reading),
      )
    }
    for (let i = 0; i < this.bones.length; i++) this.bones[i].toArray(output, offset + i * 16)
    return output
  }
}

const centred = (seed) => 2 * (seed - 0.5)
