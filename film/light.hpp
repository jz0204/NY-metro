// Relative light transport. Fluorescent strips and track work lamps are
// integrated analytically and reflected by a second trace through the scene.
// Shadow, occlusion, window and metal rays use the same shutter time.
float noise2(vec2 p) {
  vec2 i = floor(p), u = fract(p);
  u = u * u * (3.f - 2.f * u);
  unsigned a = (unsigned)(int)i.x + 65537u * (unsigned)(int)i.y;
  return mix(mix(hval(a), hval(a + 1), u.x), mix(hval(a + 65537), hval(a + 65538), u.x), u.y);
}
const vec3 warm(1.f, .733f, .447f), cool(.585f, .808f, 1.f);
vec3 atmosphere(vec3 dir, const Pixel& s) {
  float e = max(0.f, dir.y), sun = max(0.f, dot(dir, s.sunDir));
  float up = smooth(-.03f, .68f, e);
  vec3 amb = mix(vec3(1.f, .746f, .531f), vec3(.105f, .30f, .58f), sqrt(up));
  float m = 1.f - smooth(.0f, .52f, e);
  float haze = .8f * pow(sun, 6.f) + 1.8f * pow(sun, 27.f) + 2.f * pow(sun, 120.f);
  vec2 cloud = (vec2(dir.x, dir.z) * 3.7f) / (e + .075f);
  float n = noise2(cloud) * .59f + noise2(2.1f * cloud) * .28f + noise2(4.3f * cloud) * .13f;
  amb = mix(amb, vec3(1.16f, 1.05f, .99f) + m * .13f, smooth(.48f, .86f, n) * .55f);
  amb += warm * (haze + 8.f * pow(sun, 1980.f) + 14.f * smooth(.99989f, .99998f, sun));
  return amb;
}
vec3 lineLamp(vec3 n, vec3 p, float x, float y) {
  vec2 d(x - p.x, y - p.y);
  float r2 = .9f + dot(d, d);
  float angle = dot(vec2(n.x, n.y), d) * inversesqrt(r2);
  return (2.92f / (1.16f + .39f * r2)) * (.085f + .915f * sat(angle)) * vec3(.93f, 1.f, 1.f);
}
float lampReflect(vec3 p, vec3 r, float lx, float ly, float rough) {
  vec2 d = vec2(lx - p.x, ly - p.y);
  vec2 perp = normalize(vec2(r.x, r.y) + .000001f);
  float away = abs(perp.x * d.y - perp.y * d.x);
  float scale = .08f + length(d) * rough;
  return sat(1.1f - away / scale) * sat(4.f * dot(d, perp));
}
float litHead(vec3 p, float w) {
  float uptrack = -p.z;
  if (uptrack < -.3f || uptrack > 250.f) return 0.f;
  float range = .37f + .26f * max(0.f, uptrack);
  return smooth(-.3f, .36f, uptrack) * exp2(-.051f * uptrack) *
         exp2(-(sq(abs(p.x) - w) + sq(p.y - 1.55f)) / (range * range));
}
float headFog(vec3 p, vec3 ray, float dist, float w) {
  if (p.z > 0.f || ray.z < 0.05f) return 0.f;
  float travel = (-p.z - .18f) / ray.z;
  if (travel > dist + .45f || travel < .3f || travel > 95.f) return 0.f;
  vec3 where = p + travel * ray;
  float width = .21f + .031f * travel;
  float sep2 = (sq(abs(where.x) - w) + sq(where.y - 1.567f)) / (width * width);
  return smooth(-.45f, .15f, dist - travel) * ring(min(3.f, sep2) * .2f, .65f) *
         exp2(-1.25f * sep2 - .049f * travel);
}
vec3 trace(vec3 eye, vec3 ray, Pixel& s, int depth = 0, float travelled = 0.f, bool through = false) {
  RTCRayHit hit;
  if (!cast(eye, ray, layout.sky > .1f ? 560.f : 320.f, s.time, through || depth > 0 ? 1 : 3, hit)) {
    return layout.sky > .1f ? atmosphere(ray, s) : vec3(.002f, .005f, .009f);
  }
  float dist = hit.ray.tfar;
  auto& data = hit.hit;
  auto& mesh = meshes[data.geomID];
  int cat = data.geomID % 3;
  const Face& m = mesh.faces[data.primID];
  const Vertex* v = mesh.verts.data() + 3 * data.primID;
  float a = 1.f - data.u - data.v, b = data.u, c = data.v;
  vec3 p = a * v[0].p + b * v[1].p + c * v[2].p;
  if (cat == 1) p.z += (m.slide > 1.5f ? 0.f : m.slide * s.door) - s.d;
  if (cat == 2) p.z -= s.other;
  const float line = -p.z;
  if (m.group < 7.5f) p.z += s.d;
  vec4 frame = m.group > 7.5f ? vec4(0, 0, 1, 0) : coord(line);
  vec3 worldPt = eye + dist * ray;
  vec3 N = normalize(a * v[0].n + b * v[1].n + c * v[2].n);
  if (m.slide > 1.5f) {
    float a = -.65f * s.lever, ca = cos(a), sa = sin(a);
    vec2 n = vec2(N.y, N.z);
    N.y = ca * n.x - sa * n.y;
    N.z = sa * n.x + ca * n.y;
  }
  vec3 V = toLocal(frame, -ray);
  if (dot(N, V) < 0.f) N = -N;
  float nv = sat(dot(N, V)), fres = fifth(1.f - nv);
  vec3 R = reflect(-V, N), WN = xform(frame, N);
  vec3 refl = xform(frame, R);
  vec3 outside = worldPt + .0007f * WN;
  vec2 uv = a * v[0].uv + b * v[1].uv + c * v[2].uv;
  float size = m.density * s.cone * (dist + travelled) * (.50f / sqrt(.12f + nv));
  if (m.mat == 5 || m.mat == 2 || m.mat == 13) uv = fract(uv);
  vec3 texel = m.texid < 0 ? vec3(1.f) : tex[m.texid].read(uv, size);
  vec3 albedo = sqr(m.tint * texel);
  bool car = cat != 0, interior = m.group == 3, daylight = layout.sky > .1f;
  float stn = car ? layout.stn * smooth(-14.f, 6.f, layout.marker + 12.f - line) *
                        smooth(-5.f, 14.f, line + layout.length + 9.f - layout.marker)
                  : float(m.group == 1.f || m.group == 2.f && layout.stn && line < layout.marker + 12.f &&
                                                line > layout.marker - layout.length - 10.f);
  float x = p.x, y = p.y, z = p.z;
  float lampOffset = abs(fract(line / 16.f + .5f) - .5f) * 16.f;
  float phase = fract(line / 4.f + .5f);
  float pool = exp2(-.208f * lampOffset * lampOffset);
  float phaseLight = 1.f - .15f * ring(phase - .5f, .095f);
  float metal = m.metal;
  float xLight = (layout.width * .5f + .845f) * layout.side;
  float hw = .25f * layout.width + .18f;
  float beams = litHead(p, hw);
  if (s.other > layout.marker - 500.f)
    beams += litHead(vec3(-p.x + layout.lane, p.y, line - s.other), hw);
  float AO = 1.f;
  vec3 color;
  if (m.mat == 1) {
    // Two-sided, coated and lightly dirty safety glass.
    vec3 reflected = trace(outside, refl, s, 1, dist, true);
    vec3 transmitted = trace(worldPt - .0009f * WN, ray, s, 0, dist, true);
    float k = clamp(.055f + .37f * m.metal + .64f * fres, .05f, .83f);
    float stain = sq(texel.r);
    vec3 glass = mix(transmitted * vec3(.77f, .88f, .9f), reflected, k);
    return glass + vec3(.018f, .027f, .041f) * stain;
  }
  if (!depth && m.glow < .88f && dist < 55.f && m.mat != 5) {
    vec3 dir = safe(WN + s.rng.sphere());
    float reach = interior ? .32f : car ? .49f : .94f;
    float shade = shadow(outside, dir, reach * (.26f + .74f * s.rng.r()), s.time) ? 1.f : 0.f;
    AO -= shade * (car ? .34f : .47f) * (1 - smooth(28.f, 55.f, dist));
  }
  if (m.glow >= 1.f) {
    float intense = y < 1.9f && car ? 15.f : m.mat == 4 ? 1.56f : car ? 3.6f : 6.85f;
    color = albedo * intense;
    if (m.mat == 4) {
      vec2 diode = fract(104.f * uv) - .5f;
      float detail = 1.f - smooth(1.18f, 3.36f, size);
      float emphasis = mix(1.0f, 1.325f - .986f * smooth(.102f, .298f, dot(diode, diode)), detail);
      float edge = smooth(.49f, .464f, length(uv - .5f));
      color *= emphasis * (.81f + .19f * edge) * (.86f + .12f * uv.y);
      color += vec3(.028f, .046f, .063f) * (.26f + .66f * ring(uv.y - .341f - .246f * uv.x, .044f)) +
               cool * (.061f * fres);
    }
  } else {
    vec3 l;
    float hemi = .48f + .52f * N.y;
    float warmed = 0.f;
    if (interior) {
      float canopy = sat((y - 1.15f) * 2.f);
      float side = 1.f - smooth(.42f, layout.width * .5f, abs(x));
      l = (.34f + .57f * hemi + .2f * side + .1f * canopy) * vec3(.86f, .977f, 1.04f);
      l += vec3(1, .96f, .896f) * (.26f * (1.f - smooth(.91f, 1.06f, cos(z * 3.25f))));
      l *= .67f + .33f * smooth(1.03f, 1.62f, y);
      if (p.z < 1.49f) l *= .41f + .32f * stn;
      if (y < 1.514f) l *= .39f + .61f * smooth(.76f, .23f, abs(x));
      if (y > 1.52f && y < 2.085f) {
        float shade = sat((layout.width * .5f - abs(x)) / .44f);
        l *= .59f + .41f * shade;
      }
      if (y > 2.996f) l *= .76f + .18f * smooth(.64f, .94f, abs(x));
    } else {
      // Fluorescent platform strips, emergency amber fixtures and tunnel pools.
      float tunnelN = sat(dot(N, normalize(vec3(2.83f - x, 3.16f - y, lampOffset))));
      float dist2 = sq(2.88f - x) + sq(3.15f - y);
      vec3 tunnel = vec3(.014f, .024f, .038f) * (.44f + .55f * hemi) +
                    vec3(.53f, .81f, 1.f) * (.064f + .84f * tunnelN) * pool / (.84f + dist2 * .09f);
      tunnel += vec3(1.f, .335f, .07f) * .12f * pool * sat(-N.x + .33f) / (1.f + sq(x + 2.f) * .15f);
      vec3 station =
          (vec3(.115f, .142f, .161f) * (.71f + .5f * hemi) +
           (lineLamp(N, p, xLight, 4.2f) + lineLamp(N, p, xLight + 2.9f * layout.side, 4.2f) * .72f +
            lineLamp(N, p, -2.7f * layout.side, 4.4f) * .83f) *
               phaseLight);
      if (car) {
        station = station * .88f + vec3(.115f, .143f, .18f) * (.85f + .18f * cos(line * 1.57f));
        tunnel += vec3(.014f, .021f, .034f);
      }
      l = mix(tunnel, station, stn);
      l += beams * (.36f + .84f * sat(dot(N, normalize(vec3(sign(x) * hw - x, 1.56f - y, -p.z))))) *
           vec3(3.f, 2.45f, 1.54f);
      if (!car && m.group == 1.f) {
        float foot = 1 - .48f * ring(x - xLight - 1.39f * layout.side, .7f) * ring(phase - .5f, .18f) *
                             (1 - smooth(1.1f, 1.47f, y));
        l *= foot * (.76f + .24f * smooth(1.2f, 2.2f, y)) *
             (.73f + .27f * smooth(6.66f, 5.6f, x * layout.side));
      }
      if (car && y < 1.057f) l *= .58f;
      if (y < .1f) l *= .73f;
      if (!car && y < 1.1f) l *= 1.f - .79f * smooth(1.86f, .38f, abs(x)) * smooth(-2.f, 1.f, z);
      if (daylight) {
        float lam = sat(dot(WN, s.sunDir));
        float shade = 1.f;
        if (lam > .01f && depth == 0)
          shade =
              shadow(outside, normalize(s.sunDir + .011f * s.rng.sphere()), 112.f, s.time) ? .12f : 1.f;
        warmed = shade * lam;
        vec3 ambient = vec3(.40f, .54f, .77f) * (.59f + .73f * hemi);
        ambient += vec3(.21f, .138f, .071f) * (1 - hemi);
        if (y < .42f) ambient *= .75f;
        l = ambient + vec3(2.55f, 1.48f, .71f) * warmed + l * stn * .24f;
      }
    }
    color = albedo * l * AO * s.power;
    if (m.mat == 5) {
      float glass = smooth(.32f, .72f, texel.b) * sat(texel.b / (texel.r + .001f));
      color += glass * .12f * vec3(.4f, .62f, .88f);
      color += smooth(.66f, .95f, texel.r) * vec3(.82f, .44f, .12f);
    }
    if (m.mat == 2) {
      // Horizontal brushed finish on the stainless skins.
      float grain = (noise2(vec2((x + z) * 3.f, y * 522.f)) - .5f);
      color *= .96f + .23f * grain;
    }
    if (m.mat == 6) color *= vec3(1.06f, .91f, .63f);
    if (m.mat == 7) color *= vec3(.82f, .86f, .9f);
    if (m.mat == 11) color *= .62f;
    if (m.mat == 3) color *= interior ? 1.32f : .78f;
    if (m.mat == 13) {
      color *= 1.4f;
      metal *= 1.19f;
    }
    if (m.mat == 3 && !car) metal += .085f;
    if (m.mat == 8 || m.mat == 9)
      color = albedo * 1.57f;
    else if (m.glow > .001f)
      color = mix(color, albedo * (m.mat == 10 ? .835f : 1.01f), m.glow);
    if (metal > .01f && m.mat != 8 && m.mat != 9) {
      float hit = mix(.12f, .75f, stn) + .61f * pool;
      float shine = metal * (.46f + .47f * fres);
      float strip = lampReflect(p, R, xLight, 4.168f, .087f) +
                    .65f * lampReflect(p, R, -2.7f * layout.side, 4.367f, .067f);
      float env = (ring(R.y - .22f, .055f) * .24f + ring(R.y - .48f, .13f) * .25f +
                   .065f * (1.f + sin(R.y * 26.f))) *
                  hit;
      if (!interior) {
        color += AO * shine * cool *
                 ((.12f + .69f * stn) * strip * hit + env * .32f + fres * hit * .14f + beams * .72f);
        if (daylight) {
          float sun = max(.0f, dot(refl, s.sunDir));
          color += shine * (warm * (4.36f * pow(sun, 180.f) + .47f * pow(sun, 18.f)) +
                            cool * (.17f + .26f * fres) * smooth(-.175f, .29f, refl.y));
        }
      } else {
        float t = layout.width * .5f - .487f;
        float stripes =
            .58f * lampReflect(p, R, t, 3.161f, .067f) + .58f * lampReflect(p, R, -t, 3.161f, .067f);
        color += shine * vec3(.85f, .947f, 1.f) * (stripes + env * .63f + fres * .32f) * AO;
      }
      bool mirror = metal > .29f || m.mat == 3 || m.mat == 7 || m.mat == 13;
      if (!depth && mirror && dist < 44.f && m.glow < .5f) {
        float rough = metal > .69f ? .016f : metal > .31f ? .044f : .102f;
        vec3 rd = normalize(refl + (rough * (.45f + .55f * nv)) * s.rng.sphere());
        vec3 bounce = trace(outside, rd, s, 1, dist, true);
        float k = sat(.22f * metal + .158f * fres + .23f * fres * metal);
        if (m.mat == 3) k *= .52f;
        color = color * (1 - .57f * k) + k * min(bounce, vec3(2.2f)) * AO;
      }
    }
  }
  float density = (daylight ? .0093f : .021f - .007f * stn) * s.fog;
  if (interior && dist < 15.f) density *= .5f;
  vec3 fogCol = daylight ? vec3(.718f, .55f, .405f)
                         : mix(vec3(.008f, .0185f, .029f), vec3(.065f, .104f, .133f), stn);
  float tr = exp(-density * max(0.f, dist - .42f));
  color = mix(fogCol, color, m.glow > 1.f ? .17f + .83f * tr : tr);
  if (!daylight && !depth) {
    vec3 localEye = p + V * dist;
    color += headFog(localEye, -V, dist, hw) * vec3(.242f, .189f, .12f);
  }
  return max(color, vec3(.00002f));
}
