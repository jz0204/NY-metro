// The switch order is shared by the panel, labels and both rendering paths.
export const switches = [
  ['panelLight', 'PANEL', 'Panel lights', true],
  ['highBeam', 'HEAD', 'Bright headlights', true],
  ['cabLight', 'CAB', 'Cab light', false],
  ['wipers', 'WIPER', 'Wiper', false],
  ['carLight', 'CAR', 'Car lights', true],
  ['announcements', 'PA', 'Announcements', true],
  ['fan', 'FAN', 'Ventilation', true],
  ['assist', 'ASSIST', 'Brake assist', true],
]
export const panelX = 0.696,
  switchPitch = 0.031,
  panelZ = 0.266
export const switchPoint = (i) => panelX + i * switchPitch

// Approximate air indications. Service braking is blended with the
// electric brake at speed. A light holding brake keeps the car at rest.
export function brakeReadout(s) {
  const hold = s.speed < 0.07 && s.applied <= 0 ? 21 : 0
  const service = Math.max(0, -s.applied)
  const pneumatic = 1 - 0.44 * Math.min(1, s.speed / 9)
  const cylinder = Math.max(hold, Math.round(59 * service * pneumatic))
  return { cylinder, pipe: 110 - Math.round(0.59 * cylinder) }
}
export function doorReadout(s) {
  if (s.open) return s.door === 1 ? 'DOORS OPEN' : 'OPENING'
  return s.door > 0 ? 'CLOSING' : 'INTERLOCK'
}

export function fitControls(s) {
  for (const [key, , , initial] of switches) s[key] = initial
  s.wiperPhase = 0
  s.switchClick = 0
}

export function switchHit(x, z) {
  const i = Math.round((x - panelX) / switchPitch)
  if (i < 0 || i >= switches.length || Math.abs(z - panelZ) > 0.046) return
  return switches[i][0]
}

export function switchHint(s, part) {
  const item = switches.find(([key]) => key === part)
  if (item) return (s[part] ? 'Turn off ' : 'Turn on ') + item[2].toLowerCase()
}

export function flipSwitch(s, part) {
  if (s.camera !== 'Cab' || s.mode !== 'drive' || s.paused || s.finished) return false
  const item = switches.find(([key]) => key === part)
  if (!item) return false
  s[part] = !s[part]
  s.switchClick++
  s.message(item[2] + (s[part] ? ' on' : ' off'))
  return true
}

export function advanceWiper(s, dt) {
  if (!s.wipers && !s.wiperPhase) return
  const t = s.wiperPhase + dt / 1.68
  // Finish the return stroke and park the blade when switched off.
  s.wiperPhase = s.wipers ? t % 1 : t >= 1 ? 0 : t
}

export function wiperAngle(phase) {
  return 0.437 * (1 - Math.cos(2 * Math.PI * phase))
}

export function updatePanel(s, states) {
  let signature = 0
  for (let i = 0; i < switches.length; i++) {
    states[i] = s[switches[i][0]] ? 1 : 0
    signature |= states[i] << i
  }
  return signature
}

// The wiper, master controller and eight rocker switches share real hinge
// points. Apply the same local rotation to the geometry and its normals.
export const cabVertex = `
  uniform float switchState[8],wiperSweep;
  void animatePanel(inout vec3 p,inout vec3 n,float part){
    if(part==3.){
      float a=wiperSweep;
      mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
      vec2 pivot=vec2((halfWidth+.36)*.5,2.11);
      p.xy=pivot+rot*(p.xy-pivot);
      n.xy=rot*n.xy;
    }else{
      float a=-.65*power;
      vec2 pivot=vec2(2.224,.249);
      if(part>3.5){
        int idx=clamp(int(part)-4,0,7);
        a=.39*(2.*switchState[idx]-1.);
        pivot=vec2(2.224,.266);
      }
      mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
      p.yz=pivot+rot*(p.yz-pivot);
      n.yz=rot*n.yz;
    }
  }
`
