// The offline cinema renderer. Positions, surfaces, pitches and signage are
// exported from the game's live Three.js scenes. All distances in metres.
#include <embree4/rtcore.h>
#include <glm/glm.hpp>
#include <glm/gtc/type_ptr.hpp>
#include <vector>
#include <array>
#include <cmath>
#include <cstdio>
#include <cassert>
#include <algorithm>
#include <omp.h>
using namespace glm;
using std::vector;
constexpr float kPI = 3.14159265359f;
constexpr float INF = 1e5f;
const vec3 UP(0, 1, 0);
inline float sat(float x) { return clamp(x, 0.f, 1.f); }
inline float sq(float x) { return x * x; }
inline float band(float x, float r) { return sat(1 - abs(x) / r); }
inline float fifth(float x) { return x * x * x * x * x; }
inline float ring(float x, float r) { return std::exp(-sq(x / r)); }
inline float smooth(float a, float b, float x) {
  float s = sat((x - a) / (b - a));
  return s * s * (3 - 2 * s);
}
inline vec3 safe(vec3 v) { return v * inversesqrt(max(1.e-14f, dot(v, v))); }
inline float lum(vec3 x) { return dot(x, vec3(.211f, .715f, .074f)); }
inline vec3 sqr(vec3 v) { return v * v; }
inline uint32_t hash32(uint32_t n) {
  n ^= n >> 16;
  n *= 0x7feb352d;
  n ^= n >> 15;
  n *= 0x846ca68b;
  n ^= n >> 16;
  return n;
}
inline float hval(unsigned v) { return (hash32(v) >> 8) * (1.f / 16777216.f); }
struct RNG {
  uint32_t seed;
  inline float r() {
    seed = seed * 1664525U + 1013904223U;
    return float(seed >> 8) * (1.f / 16777216.f);
  }
  inline vec3 sphere() {
    float z = 2 * r() - 1, a = 2 * kPI * r(), s = sqrt(max(0.f, 1 - z * z));
    return vec3(cos(a) * s, sin(a) * s, z);
  }
};

struct Camera {
  float d;
  vec3 pos, at;
  float fov, roll, focus, aperture, door, opposing, light, sun, yaw, exposure, fog, lever;
};
static_assert(sizeof(Camera) == 19 * 4);
struct Layout {
  float marker, sky, stn, length, width, pitch, cars, side, lane;
};
struct CameraBasis {
  vec3 eye, front, right, up;
  float focus, zoom;
};
Layout layout;
vector<vec4> rail;
vec4 refData;
vec4 coord(float distance) {
  float f = (distance + 1024.f) * .25f;
  int index = clamp((int)f, 0, (int)rail.size() - 2);
  vec4 here = mix(rail[index], rail[index + 1], f - index);
  vec2 a = normalize(vec2(here.z, here.w));
  return vec4(here.x, here.y, a.x, a.y);
}
inline vec3 world(vec4 f, vec3 p) { return vec3(f.x + p.x * f.z, p.y, f.y + p.x * f.w); }
inline vec3 xform(vec4 f, vec3 v) { return vec3(f.z * v.x - f.w * v.z, v.y, f.w * v.x + f.z * v.z); }
inline vec3 toLocal(vec4 f, vec3 v) { return vec3(f.z * v.x + f.w * v.z, v.y, -f.w * v.x + f.z * v.z); }
vec3 world(vec3 p) { return world(coord(-p.z), p); }
CameraBasis camera(Camera c) {
  vec3 offset = vec3(0, 0, c.d);
  CameraBasis b;
  b.eye = world(c.pos - offset);
  vec3 at = world(c.at - offset);
  b.front = normalize(at - b.eye);
  vec3 rt = normalize(cross(b.front, UP)), up = cross(rt, b.front);
  float roll = c.roll * kPI / 180.f;
  b.right = rt * cos(roll) + up * sin(roll);
  b.up = cross(b.right, b.front);
  b.zoom = tan(c.fov * 0.5f * kPI / 180.f);
  b.focus = c.focus > 0.f ? c.focus : length(at - b.eye);
  return b;
}

struct Pixels {
  int w, h;
  vector<vec3> rgb;
  void set(int width, int height, const vec3* data) {
    w = width;
    h = height;
    rgb.assign(data, data + w * h);
  }
  vec3 at(int x, int y) const { return rgb[clamp(x, 0, w - 1) + w * clamp(y, 0, h - 1)]; }
  vec3 read(vec2 xy) const {
    float u = xy.x * w - .5f, v = xy.y * h - .5f;
    int x = (int)floor(u), y = (int)floor(v);
    return mix(mix(at(x, y), at(x + 1, y), u - x), mix(at(x, y + 1), at(x + 1, y + 1), u - x), v - y);
  }
};
struct Texture {
  vector<Pixels> mip;
  void upload(int width, int height, const vec3* data) {
    mip.clear();
    mip.reserve(16);
    mip.emplace_back().set(width, height, data);
    while (width > 1 || height > 1) {
      auto& old = mip.back();
      width = max(1, width / 2);
      height = max(1, height / 2);
      auto& m = mip.emplace_back();
      m.w = width;
      m.h = height;
      m.rgb.resize(width * height);
      for (int y = 0; y < height; ++y)
        for (int x = 0; x < width; ++x)
          m.rgb[x + y * width] = .25f * (old.at(2 * x, 2 * y) + old.at(2 * x, 2 * y + 1) +
                                         old.at(2 * x + 1, 2 * y) + old.at(2 * x + 1, 2 * y + 1));
    }
  }
  vec3 read(vec2 uv, float size) const {
    if (size <= 1.f) return mip[0].read(uv);
    float level = clamp(log2(size), .0f, float(mip.size() - 1));
    int i = int(level);
    if (i + 1 >= (int)mip.size()) return mip.back().read(uv);
    return mix(mip[i].read(uv), mip[i + 1].read(uv), level - i);
  }
};
constexpr int MAX_TEX = 240;
Texture tex[MAX_TEX];
struct Vertex {
  vec3 p, n;
  vec2 uv;
};
struct Face {
  vec3 tint;
  float metal, glow, group, slide, density;
  int texid, mat;
};
struct Mesh {
  vector<Vertex> verts;
  vector<Face> faces;
  RTCGeometry geom{};
  vec3* buffer[2]{};
  float lastD[2] = {-1.e8f, -1.e8f}, lastDoor[2] = {-1.e8f, -1.e8f}, lastLever[2] = {-1.e8f, -1.e8f};
};
Mesh meshes[6];
RTCDevice device{};
RTCScene scene{};
inline float distanceCoord(int group, const Camera& c) {
  return group == 1 ? c.d : group == 2 ? c.opposing : 0.f;
}
bool positions(int id, int step, const Camera& cam) {
  auto& m = meshes[id];
  if (m.faces.empty()) return false;
  int group = id % 3;
  float d = distanceCoord(group, cam);
  if (m.lastD[step] == d &&
      (group != 1 || (m.lastDoor[step] == cam.door && m.lastLever[step] == cam.lever)))
    return false;
  m.lastD[step] = d;
  m.lastDoor[step] = cam.door;
  m.lastLever[step] = cam.lever;
  vec3* target = m.buffer[step];
  const Vertex* v = m.verts.data();
  for (int i = 0, n = (int)m.faces.size(); i < n; i++) {
    const Face& mat = m.faces[i];
    float s = mat.slide > 1.5f ? -d : mat.slide * cam.door - d;
    for (int j = 0; j < 3; ++j) {
      vec3 p = v[3 * i + j].p;
      if (mat.group > 7.5f) {
        target[3 * i + j] = p;
        continue;
      }
      if (mat.slide > 1.5f) {
        vec2 pivot(2.224f, .249f);
        vec2 q = vec2(p.y, p.z) - pivot;
        float a = -.65f * cam.lever, ca = cos(a), sa = sin(a);
        p.y = pivot.x + ca * q.x - sa * q.y;
        p.z = pivot.y + sa * q.x + ca * q.y;
      }
      p.z += s;
      target[3 * i + j] = world(p);
    }
  }
  return true;
}
extern "C" void start(const vec4* data, int n, Layout* layoutPtr) {
  layout = *layoutPtr;
  if (!device) device = rtcNewDevice("threads=4");
  scene = rtcNewScene(device);
  rtcSetSceneFlags(scene, RTC_SCENE_FLAG_DYNAMIC | RTC_SCENE_FLAG_ROBUST);
  rtcSetSceneBuildQuality(scene, RTC_BUILD_QUALITY_LOW);
  rail.clear();
  rail.reserve(n);
  vec4 ref = refData = data[int(.25f * (layout.marker + 1024.f))];
  vec2 r = normalize(vec2(ref.z, ref.w)), z(-r.y, r.x);
  for (int i = 0; i < n; i++) {
    vec2 p(data[i].x - ref.x, data[i].y - ref.y), a(data[i].z, data[i].w);
    rail.emplace_back(dot(p, r), dot(p, z), dot(a, r), dot(a, z));
  }
}
extern "C" void uploadTexture(int id, int width, int height, const vec3* data) {
  assert(id >= 0 && id < MAX_TEX);
  tex[id].upload(width, height, data);
}
extern "C" void addInstances(const Vertex* geom, int count, const float* ins, int n, int cat, int texid,
                             int mat) {
  auto& batch = meshes[cat + (mat == 1 ? 3 : 0)];
  for (int object = 0; object < n; ++object) {
    const float* d = ins + 23 * object;
    mat4 x = make_mat4(d);
    vec3 scale(length(vec3(x[0])), length(vec3(x[1])), length(vec3(x[2])));
    mat3 norm = mat3(x);
    for (int j = 0; j < 3; j++) norm[j] /= sq(scale[j]);
    // Keep modular slabs sealed on curves where the track fans out.
    if (cat == 0 && d[21] < 7.5f && abs(scale.z - 4.f) < .12f) x[2] *= 1.011f;
    Face face{make_vec3(d + 16), d[19], d[20], d[21], d[22], 0, texid, mat};
    if (cat == 1 && face.slide < 1.5f && d[12] * layout.side <= 0) face.slide = 0;
    for (int i = 0; i < count; i += 3) {
      Vertex t[3];
      for (int j = 0; j < 3; j++) {
        auto v = geom[i + j];
        v.p = vec3(x * vec4(v.p, 1));
        v.n = norm * v.n;
        if (mat == 13) v.uv.y *= max(1.f, floor(.5f + scale.z / 2.9f));
        if (mat == 2 && scale.z > 3.1f) {
          float k = max(1.f, floor(.5f + scale.z * .5f));
          if (abs(geom[i + j].n.y) > .99f)
            v.uv.y *= k;
          else if (abs(geom[i + j].n.x) > .9f)
            v.uv.x *= k;
        }
        if (face.group > 7.5f) {
          v.p = toLocal(refData, v.p - vec3(refData.x, 0, refData.y));
          v.n = toLocal(refData, v.n);
          if (mat == 5) v.uv *= vec2(max(1.f, floor(.5f + scale.x / 13.f)), max(.28f, scale.y / 13.1f));
        }
        if (cat == 2) {
          v.p.x = layout.lane - v.p.x;
          v.p.z = -v.p.z;
          v.n.x = -v.n.x;
          v.n.z = -v.n.z;
          face.slide = 0;
        }
        t[j] = v;
      }
      vec3 a = t[1].p - t[0].p, b = t[2].p - t[0].p;
      float area = length(cross(a, b));
      if (area < 1.e-10f) continue;
      if (texid >= 0) {
        auto& img = tex[texid].mip[0];
        vec2 dims(img.w, img.h), A = (t[1].uv - t[0].uv) * dims, B = (t[2].uv - t[0].uv) * dims;
        face.density = sqrt(abs(A.x * B.y - A.y * B.x) / area);
      }
      batch.faces.push_back(face);
      batch.verts.insert(batch.verts.end(), t, t + 3);
    }
  }
}
extern "C" void assemble() {
  for (int id = 0; id < 6; id++) {
    auto& m = meshes[id];
    if (m.faces.empty()) continue;
    RTCGeometry g = m.geom = rtcNewGeometry(device, RTC_GEOMETRY_TYPE_TRIANGLE);
    bool moving = id % 3 != 0;
    if (moving) rtcSetGeometryTimeStepCount(g, 2);
    rtcSetGeometryMask(g, id >= 3 ? 2 : 1);
    rtcSetGeometryBuildQuality(g, moving ? RTC_BUILD_QUALITY_REFIT : RTC_BUILD_QUALITY_MEDIUM);
    for (int i = 0; i < (moving ? 2 : 1); i++) {
      m.buffer[i] = (vec3*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, i, RTC_FORMAT_FLOAT3, 12,
                                                   m.verts.size());
      Camera c{};
      c.d = layout.marker;
      c.opposing = c.d;
      positions(id, i, c);
    }
    auto idx = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12,
                                                  m.faces.size());
    for (unsigned i = 0; i < m.verts.size(); i++) idx[i] = i;
    rtcCommitGeometry(g);
    rtcAttachGeometryByID(scene, g, id);
  }
  rtcCommitScene(scene);
}
extern "C" void finish() {
  if (!scene) return;
  for (auto& m : meshes) {
    if (m.geom) rtcReleaseGeometry(m.geom);
    m = Mesh{};
  }
  rtcReleaseScene(scene);
  scene = nullptr;
}

struct Pixel {
  float time, cone, d, other, door, exposure, sun, power, fog, lever;
  vec3 sunDir;
  RNG rng;
};
inline bool cast(vec3 src, vec3 dir, float dist, float time, int mask, RTCRayHit& q) {
  q.ray = {src.x, src.y, src.z, .0004f, dir.x, dir.y, dir.z, time, dist, (unsigned)mask, 0, 0};
  q.hit.geomID = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(scene, &q);
  return q.hit.geomID != RTC_INVALID_GEOMETRY_ID;
}
inline bool shadow(vec3 src, vec3 dir, float dist, float time) {
  RTCRay ray{src.x, src.y, src.z, .0006f, dir.x, dir.y, dir.z, time, dist, 1, 0, 0};
  rtcOccluded1(scene, &ray);
  return ray.tfar < 0;
}
#include "light.hpp"
extern "C" void render(int w, int h, int spp, int seed, const Camera& c0, const Camera& c1,
                       vec3* target) {
  bool updates = false;
  for (int id = 0; id < 6; ++id) {
    if (id % 3 == 0 || meshes[id].faces.empty()) continue;
    bool updated = false;
    for (int j = 0; j < 2; j++)
      if (positions(id, j, j == 0 ? c0 : c1)) {
        rtcUpdateGeometryBuffer(meshes[id].geom, RTC_BUFFER_TYPE_VERTEX, j);
        updated = true;
      }
    if (updated) {
      rtcCommitGeometry(meshes[id].geom);
      updates = true;
    }
  }
  if (updates) rtcCommitScene(scene);
  const CameraBasis ca = camera(c0), cb = camera(c1);
  const float inv = 1.f / spp, scale = 2.f / h;
  vec3 sunDir = normalize(vec3(cos(c0.yaw), c0.sun, sin(c0.yaw)));
  const bool stable =
      length(cb.eye - ca.eye) < 1.e-6f && length(cb.front - ca.front) < 1.e-6f && ca.zoom == cb.zoom;
#pragma omp parallel for num_threads(4) schedule(dynamic, 1)
  for (int block = 0; block < ((h + 7) / 8) * ((w + 15) / 16); block++) {
    int ox = block % ((w + 15) / 16) * 16, oy = block / ((w + 15) / 16) * 8;
    for (int y = oy; y < min(h, oy + 8); ++y)
      for (int x = ox; x < min(w, ox + 16); ++x) {
        unsigned n = (unsigned)(y * w + x);
        unsigned hsh = hash32(n ^ ((unsigned)seed * 4667741u));
        RNG rng{hsh};
        vec3 result(0.f);
        float rx = rng.r(), ry = rng.r(), rt = rng.r(), ra = rng.r(), rr = rng.r();
        for (int i = 0; i < spp; i++) {
          float shutter = fract((i + .5f) * inv + rt);
          float sx = (x + fract(rx + .754877666f * i) - .5f * w) * scale;
          float sy = (.5f * h - y - fract(ry + .569840291f * i)) * scale;
          CameraBasis b = ca;
          if (!stable) {
            b.eye = mix(ca.eye, cb.eye, shutter);
            b.front = mix(ca.front, cb.front, shutter);
            b.up = mix(ca.up, cb.up, shutter);
            b.right = mix(ca.right, cb.right, shutter);
            b.zoom = mix(ca.zoom, cb.zoom, shutter);
          }
          b.focus = mix(ca.focus, cb.focus, shutter);
          vec3 origin = b.eye, direction = b.front + (b.zoom * sx) * b.right + (b.zoom * sy) * b.up;
          if (c0.aperture > 0.f) {
            float radius = c0.aperture * sqrt(fract(rr + .428571f * i));
            float az = 2.f * kPI * fract(ra + .618034f * i);
            vec3 aperture = radius * (cos(az) * b.right + sin(az) * b.up);
            origin += aperture;
            direction -= aperture / b.focus;
          }
          Pixel p;
          p.time = shutter;
          p.cone = b.zoom * scale;
          p.d = mix(c0.d, c1.d, shutter);
          p.other = mix(c0.opposing, c1.opposing, shutter);
          p.door = mix(c0.door, c1.door, shutter);
          p.sun = c0.sun;
          p.sunDir = sunDir;
          p.fog = c0.fog;
          p.power = c0.light;
          p.lever = mix(c0.lever, c1.lever, shutter);
          p.rng.seed = hash32(hsh + 1735831u * i);
          vec3 probe = trace(origin, normalize(direction), p);
          result += probe;
        }
        target[n] = result * (inv * c0.exposure);
      }
  }
}
