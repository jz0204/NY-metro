const radians = Math.PI / 180
const latitude = 40.754 * radians,
  longitude = -73.986
// Solar elevation uses the fractional year series for equation of time and
// declination. UTC avoids DST jumps at the two NYC clock changes each year.
// The world axes are east (+x), zenith (+y), south (+z).
export function sunPosition(epochSeconds) {
  const date = new Date(epochSeconds * 1000)
  const year = date.getUTCFullYear()
  const start = Date.UTC(year, 0, 1) / 1000
  const days = (Date.UTC(year + 1, 0, 1) / 1000 - start) / 86400
  const g = ((2 * Math.PI) / days) * ((epochSeconds - start) / 86400 - 0.5)
  const c = Math.cos,
    s = Math.sin
  const offset =
    229.18 * (0.000075 + 0.001868 * c(g) - 0.032077 * s(g) - 0.014615 * c(2 * g) - 0.040849 * s(2 * g))
  const dec =
    0.006918 -
    0.399912 * c(g) +
    0.070257 * s(g) -
    0.006758 * c(2 * g) +
    0.000907 * s(2 * g) -
    0.002697 * c(3 * g) +
    0.00148 * s(3 * g)
  const H = ((epochSeconds % 86400) / 240 + longitude + offset / 4 - 180) * radians
  return [
    -c(dec) * s(H),
    s(latitude) * s(dec) + c(latitude) * c(dec) * c(H),
    s(latitude) * c(dec) * c(H) - c(latitude) * s(dec),
  ]
}
export const skies = {
  local: 'New York time',
  dawn: 'Morning',
  day: 'Midday',
  gold: 'Sunset',
  night: 'Night',
}
const presets = { dawn: [81, 18], day: [179, 59], gold: [279, 5], night: [0, -27] }
export function illumination(mode, clock) {
  const preset = presets[mode]
  const axis = preset
    ? [
        Math.sin(radians * preset[0]) * Math.cos(radians * preset[1]),
        Math.sin(radians * preset[1]),
        -Math.cos(radians * preset[0]) * Math.cos(radians * preset[1]),
      ]
    : sunPosition(clock)
  const y = axis[1]
  const fade = (a, b) => {
    const t = Math.max(0, Math.min(1, (y - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return {
    axis,
    sun: fade(-0.023, 0.136),
    day: fade(-0.135, 0.182),
    twilight: fade(-0.158, 0.034) * (1 - fade(0.066, 0.447)),
    lights: 1 - fade(-0.092, 0.074),
  }
}

// Windows are grouped into floors and rooms on the four facade materials.
// A stable per-building seed keeps those rooms lit as the camera moves.
export const windows = `
#ifdef FACADES
 vec3 roomLights(vec3 p,vec3 albedo,vec2 uv){
   vec2 cell;
   vec2 halfSize;
   #if BLOCK_STYLE==0
     cell=vec2(uv.x*6.19-.107,uv.y*4.38-.017);halfSize=vec2(.244,.308);
   #elif BLOCK_STYLE==1
     cell=vec2(uv.x*8.5,uv.y*5.96);halfSize=vec2(.438,.356);
   #elif BLOCK_STYLE==2
     cell=vec2(uv.x*5.96,uv.y*3.99+.017);halfSize=vec2(.226,.314);
   #else
     cell=vec2(uv.x*3.15-.053,uv.y*4.31-.053);halfSize=vec2(.38,.338);
   #endif
   vec2 panel=abs(fract(cell)-.5);
   vec2 opening=1.-smoothstep(halfSize-.036,halfSize+.033,panel);
   float r=fract(74.33*sin(dot(floor(cell),vec2(135.,36.4))+floor(p.x*.032)*.93+floor(p.z*.033)*12.4));
   float amount=(.063+.907*step(.606,r))*(1.-.57*step(.45,r)*step(r,.73));
   vec3 hue=mix(vec3(.79,1.01,1.4),vec3(1.642,.852,.329),smoothstep(.661,.832,r));
   return hue*opening.x*opening.y*amount*(.33+.82*albedo.g);
 }
#endif`
