// WebGL2 (GLSL ES 3.00) port of terrain.wgsl: line-for-line the same terrain, contours and sky.
// Keep the two in step. Any change to one belongs in the other.
//
// renderer-gl.ts prepends `#version 300 es`, the GRID_X / GRID_Y / BAKE_X / BAKE_Y /
// HEIGHTMAP_SIZE constants, one stage define (VS or FS), one pass define (SKY, BAKE or MESH), and
// BAKED when the float bake target is available (EXT_color_buffer_float).

precision highp float;
precision highp int;

layout(std140) uniform Uniforms {
  mat4 viewProj;
  /// eye.xyz, line scale (device pixels per line-width pixel; 1 except on phones)
  vec4 camPos;
  /// resolution.xy, time, reveal (0..1 fade-in)
  vec4 frame;
  /// pointer in NDC (x, y), press (0..1), aspect
  vec4 pointer;
  /// Shape values in SHAPE_FIELDS order (shape.ts).
  vec4 shape[7];
  /// editor brush ring: x, y, radius, visible (0/1)
  vec4 brush;
} u;

/// Sculpted height offsets stretched over the whole plane (R32F, read with texelFetch).
uniform highp sampler2D heightmap;

// ---------- terrain ----------

const uint S_SIZEX = 0u;
const uint S_SIZEY = 1u;
const uint S_BASE = 2u;
const uint S_UNDAMP = 3u;
const uint S_UNDSCALE = 4u;
const uint S_UNDROUGH = 5u;
const uint S_UNDSTRETCH = 6u;
const uint S_UNDANGLE = 7u;
const uint S_UNDWARP = 8u;
const uint S_SEED = 9u;
const uint S_DRIFT = 10u;
const uint S_RIDGEAMP = 11u;
const uint S_RIDGEANGLE = 12u;
const uint S_RIDGEOFFSET = 13u;
const uint S_RIDGEWIDTH = 14u;
const uint S_TILTX = 15u;
const uint S_TILTY = 16u;
const uint S_BENDX = 17u;
const uint S_BENDY = 18u;
const uint S_BAND = 19u;
const uint S_LINEWIDTH = 20u;
const uint S_GLOW = 21u;
const uint S_HUESTART = 22u;
const uint S_HUEPERLINE = 23u;
const uint S_MORPH = 24u;

const float DEG = 0.017453292;
const float TAU = 6.283185307;

float sv(uint i) {
  return u.shape[i / 4u][i % 4u];
}

/// Integer hash; identical to hash() in shape.ts so picking matches the picture.
/// uint(int) keeps the bit pattern, like WGSL's bitcast.
uint ihash(int ix, int iy, uint seed) {
  uint h = (uint(ix) * 0x8da6b343u) ^ (uint(iy) * 0xd8163841u) ^ (seed * 0xcb1ab31fu);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

/// A lattice corner's slope. `spin` turns each one at its own rate and direction, so hills rise and
/// sink in place.
vec2 slope(int ix, int iy, uint seed, float spin) {
  uint h = ihash(ix, iy, seed);
  float rate = (0.6 + float(h & 255u) / 320.0) * ((h & 256u) == 0u ? 1.0 : -1.0);
  float a = float(h) * (TAU / 4294967296.0) + spin * rate;
  return vec2(cos(a), sin(a));
}

/// Gradient noise with a quintic fade (C2-smooth, so contours never crease). Roughly -1..1.
float gnoise(vec2 p, uint seed, float spin) {
  ivec2 i = ivec2(floor(p));
  vec2 f = p - floor(p);
  float g00 = dot(slope(i.x, i.y, seed, spin), f);
  float g10 = dot(slope(i.x + 1, i.y, seed, spin), f - vec2(1.0, 0.0));
  float g01 = dot(slope(i.x, i.y + 1, seed, spin), f - vec2(0.0, 1.0));
  float g11 = dot(slope(i.x + 1, i.y + 1, seed, spin), f - vec2(1.0, 1.0));
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 1.4 * mix(mix(g00, g10, w.x), mix(g01, g11, w.x), w.y);
}

float fbm(vec2 p0, uint octaves, float gain, uint seed, float spin) {
  float c = cos(0.6);
  float s = sin(0.6);
  vec2 p = p0;
  float sum = 0.0;
  float amp = 1.0;
  float norm = 0.0;
  for (uint i = 0u; i < octaves; i++) {
    sum += amp * gnoise(p, seed + i, spin);
    norm += amp;
    amp *= gain;
    p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) * 2.03;
  }
  return sum / norm;
}

/// The analytic land: height z over the x/y plane. Mirrors shapeHeight() in shape.ts.
float shapeHeight(float x, float y) {
  float t = u.frame.z;
  uint seed = uint(sv(S_SEED));
  // Undulations: smooth fractal noise, stretched along a direction and gently swirled.
  float ca = cos(sv(S_UNDANGLE) * DEG);
  float sa = sin(sv(S_UNDANGLE) * DEG);
  vec2 q = vec2((ca * x + sa * y) / (sv(S_UNDSCALE) * sv(S_UNDSTRETCH)), (-sa * x + ca * y) / sv(S_UNDSCALE))
         + t * sv(S_DRIFT) * vec2(0.02, 0.013);
  vec2 warp = vec2(fbm(q * 0.5 + vec2(5.2, 1.3), 2u, 0.5, seed + 50u, 0.0), fbm(q * 0.5 + vec2(1.7, 9.2), 2u, 0.5, seed + 80u, 0.0));
  q += sv(S_UNDWARP) * warp;
  float und = sv(S_UNDAMP) * fbm(q, 5u, sv(S_UNDROUGH), seed, t * sv(S_MORPH));
  // Ridge: a broad raised band across the whole plane.
  float ra = sv(S_RIDGEANGLE) * DEG;
  float d = (sin(ra) * x - cos(ra) * y + sv(S_RIDGEOFFSET)) / sv(S_RIDGEWIDTH);
  float ridge = sv(S_RIDGEAMP) * exp(-d * d);
  vec2 b = vec2(x, y) / 100.0;
  float plane = sv(S_TILTX) * x + sv(S_TILTY) * y + sv(S_BENDX) * b.x * b.x + sv(S_BENDY) * b.y * b.y;
  return sv(S_BASE) + und + ridge + plane;
}

float hmLoad(int i, int j) {
  int n = int(HEIGHTMAP_SIZE) - 1;
  return texelFetch(heightmap, ivec2(clamp(i, 0, n), clamp(j, 0, n)), 0).r;
}

float catmull(float p0, float p1, float p2, float p3, float t) {
  return p1 + 0.5 * t * (p2 - p0 + t * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + t * (3.0 * (p1 - p2) + p3 - p0)));
}

/// Sculpted offset, bicubic so brush strokes stay smooth (bilinear would crease the contours).
float sculpt(float x, float y) {
  vec2 uv = (vec2(x / sv(S_SIZEX), y / sv(S_SIZEY)) + 0.5) * float(HEIGHTMAP_SIZE - 1u);
  ivec2 b = ivec2(floor(uv));
  vec2 f = uv - floor(uv);
  float rows[4];
  for (int j = 0; j < 4; j++) {
    int r = b.y + j - 1;
    rows[j] = catmull(hmLoad(b.x - 1, r), hmLoad(b.x, r), hmLoad(b.x + 1, r), hmLoad(b.x + 2, r), f.x);
  }
  return catmull(rows[0], rows[1], rows[2], rows[3], f.y);
}

float terrain(float x, float y) {
  return shapeHeight(x, y) + sculpt(x, y);
}

// ---------- baked height ----------
// Each frame the BAKE pass evaluates the land once per texel of a BAKE_X x BAKE_Y float texture;
// the mesh and the contours read it back bicubically (C1, so contours don't crease) instead of
// re-running the noise per vertex and per pixel. Texels sit on nodes spanning the plane edge to
// edge: texel i is at x = (i / (BAKE_X - 1) - 0.5) * sizeX. Without BAKED, the analytic path.

#ifdef BAKED
uniform highp sampler2D baked;

float bakedLoad(int i, int j) {
  return texelFetch(baked, ivec2(clamp(i, 0, int(BAKE_X) - 1), clamp(j, 0, int(BAKE_Y) - 1)), 0).r;
}

float heightAt(float x, float y) {
  vec2 uv = (vec2(x / sv(S_SIZEX), y / sv(S_SIZEY)) + 0.5) * vec2(float(BAKE_X - 1u), float(BAKE_Y - 1u));
  ivec2 b = ivec2(floor(uv));
  vec2 f = uv - floor(uv);
  float rows[4];
  for (int j = 0; j < 4; j++) {
    int r = b.y + j - 1;
    rows[j] = catmull(bakedLoad(b.x - 1, r), bakedLoad(b.x, r), bakedLoad(b.x + 1, r), bakedLoad(b.x + 2, r), f.x);
  }
  return catmull(rows[0], rows[1], rows[2], rows[3], f.y);
}
#else
float heightAt(float x, float y) {
  return terrain(x, y);
}
#endif

/// A pastel spectrum: hue 0 red, 0.33 green, 0.66 blue, wrapping. The mix toward white sets how pastel.
vec3 palette(float h) {
  float k = fract(h) * 6.0;
  vec3 rgb = clamp(abs(fract(vec3(k / 6.0) + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, vec3(0.0), vec3(1.0));
  vec3 c = rgb * rgb * (3.0 - 2.0 * rgb);
  return mix(vec3(1.0), c, 0.68);
}

/// The matrices use WebGPU's 0..1 depth; WebGL clips z to -1..1.
vec4 toGlClip(vec4 p) {
  return vec4(p.xy, 2.0 * p.z - p.w, p.w);
}

// ---------- mesh ----------

#if defined(MESH) && defined(VS)
out vec3 vWorld;
out float vDent;

// Two triangles per quad: (0,0) (1,0) (0,1) / (0,1) (1,0) (1,1).
const uvec2 OFFS[6] = uvec2[6](uvec2(0u, 0u), uvec2(1u, 0u), uvec2(0u, 1u), uvec2(0u, 1u), uvec2(1u, 0u), uvec2(1u, 1u));

void main() {
  uint vi = uint(gl_VertexID);
  uint quad = vi / 6u;
  uint corner = vi % 6u;
  uvec2 cell = uvec2(quad % GRID_X, quad / GRID_X) + OFFS[corner];
  float x = (float(cell.x) / float(GRID_X) - 0.5) * sv(S_SIZEX);
  float y = (float(cell.y) / float(GRID_Y) - 0.5) * sv(S_SIZEY);
  vec3 p = vec3(x, y, heightAt(x, y));

  // A gentle dent under the pointer, measured on screen so it always sits under the cursor.
  vec4 clip0 = u.viewProj * vec4(p, 1.0);
  vec2 ndc = clip0.xy / max(clip0.w, 0.01);
  vec2 d = (ndc - u.pointer.xy) * vec2(u.pointer.w, 1.0);
  float dent = u.pointer.z * 2.0 * sv(S_BAND) * exp(-dot(d, d) / 0.02);
  p.z -= dent;

  gl_Position = toGlClip(u.viewProj * vec4(p, 1.0));
  vWorld = p;
  vDent = dent;
}
#endif

#if defined(MESH) && defined(FS)
in vec3 vWorld;
in float vDent;
out vec4 outColor;

void main() {
  float h = heightAt(vWorld.x, vWorld.y) - vDent;
  float band = h / sv(S_BAND);
  float w = max(fwidth(band), 1e-4);               // band units per pixel
  float f = fract(band);
  float px = min(f, 1.0 - f) / w;                   // distance to the nearest line, in pixels
  float k = u.camPos.w;                             // keeps lines the same size on dense screens
  float half_ = 0.5 * sv(S_LINEWIDTH) * k;
  float core = 1.0 - smoothstep(half_ - 0.5, half_ + 0.6, px);
  float glow = sv(S_GLOW) * (0.35 * exp(-px / k * 0.5) + 0.12 * exp(-px / k * 0.12));
  // Where lines crowd closer than a few pixels, dim them so they don't shimmer into a solid sheet.
  float legible = mix(1.0, 0.35, smoothstep(0.15, 0.5, w * k));
  // Colour comes only from which contour this is (its z level), so each line is one colour.
  float hue = sv(S_HUESTART) + round(band) * sv(S_HUEPERLINE);
  vec3 col = vec3(0.044, 0.048, 0.064) + palette(hue) * (core * 1.3 + glow) * legible;
  // Editor brush ring.
  if (u.brush.w > 0.5) {
    float r = distance(vWorld.xy, u.brush.xy);
    float rw = max(fwidth(r), 1e-4);
    col += vec3(1.0) * 0.8 * (1.0 - smoothstep(0.0, 1.5 * rw, abs(r - u.brush.z)));
  }
  col = col / (1.0 + col * 0.35);
  outColor = vec4(col * u.frame.w, 1.0);
}
#endif

// ---------- bake ----------

#if defined(BAKE) && defined(VS)
void main() {
  int i = gl_VertexID;
  gl_Position = vec4(vec2(float((i << 1) & 2), float(i & 2)) * 2.0 - 1.0, 0.0, 1.0);
}
#endif

#if defined(BAKE) && defined(FS)
out vec4 outColor; // R32F target: only .r is kept

void main() {
  vec2 i = floor(gl_FragCoord.xy);
  float x = (i.x / float(BAKE_X - 1u) - 0.5) * sv(S_SIZEX);
  float y = (i.y / float(BAKE_Y - 1u) - 0.5) * sv(S_SIZEY);
  outColor = vec4(terrain(x, y), 0.0, 0.0, 1.0);
}
#endif

// ---------- sky ----------

#if defined(SKY) && defined(VS)
out vec2 vUv;

void main() {
  int i = gl_VertexID;
  vec2 p = vec2(float((i << 1) & 2), float(i & 2)) * 2.0 - 1.0;
  gl_Position = vec4(p, 1.0, 1.0);
  vUv = p;
}
#endif

#if defined(SKY) && defined(FS)
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 uv = vUv;
  vec3 col = vec3(0.043, 0.047, 0.063);
  col *= 1.0 - 0.15 * dot(uv, uv) * 0.5;
  outColor = vec4(col * u.frame.w, 1.0);
}
#endif
