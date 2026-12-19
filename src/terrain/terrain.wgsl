// Rolling land on the x/y plane (Z-up), drawn as glowing topographic contour lines of equal z on
// black, each line one colour set by its height (after keyframe 4).
//
// Shape parameters and the sculpted height map come from public/terrain.json (made in /editor).
// GRID_X, GRID_Y, BAKE_X, BAKE_Y and HEIGHTMAP_SIZE are prepended by renderer.ts.
//
// Rendered as a displaced grid mesh with 4x MSAA: every pixel knows its exact position on the land,
// and the contour is evaluated from the height there in the fragment shader (not interpolated from
// the mesh), so lines stay smooth and don't kink at triangle edges. The height itself is baked once
// a frame into a float texture (the bake pass) and read back bicubically.

struct Uniforms {
  viewProj: mat4x4f,
  /// eye.xyz, line scale (device pixels per line-width pixel; 1 except on phones)
  camPos: vec4f,
  /// resolution.xy, time, reveal (0..1 fade-in)
  frame: vec4f,
  /// pointer in NDC (x, y), press (0..1), aspect
  pointer: vec4f,
  /// Shape values in SHAPE_FIELDS order (shape.ts).
  shape: array<vec4f, 7>,
  /// editor brush ring: x, y, radius, visible (0/1)
  brush: vec4f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
/// Sculpted height offsets stretched over the whole plane.
@group(0) @binding(1) var heightmap: texture_2d<f32>;
/// This frame's land height, written by the bake pass (see heightAt).
@group(0) @binding(2) var baked: texture_2d<f32>;

// ---------- terrain ----------

const S_SIZEX: u32 = 0u;
const S_SIZEY: u32 = 1u;
const S_BASE: u32 = 2u;
const S_UNDAMP: u32 = 3u;
const S_UNDSCALE: u32 = 4u;
const S_UNDROUGH: u32 = 5u;
const S_UNDSTRETCH: u32 = 6u;
const S_UNDANGLE: u32 = 7u;
const S_UNDWARP: u32 = 8u;
const S_SEED: u32 = 9u;
const S_DRIFT: u32 = 10u;
const S_RIDGEAMP: u32 = 11u;
const S_RIDGEANGLE: u32 = 12u;
const S_RIDGEOFFSET: u32 = 13u;
const S_RIDGEWIDTH: u32 = 14u;
const S_TILTX: u32 = 15u;
const S_TILTY: u32 = 16u;
const S_BENDX: u32 = 17u;
const S_BENDY: u32 = 18u;
const S_BAND: u32 = 19u;
const S_LINEWIDTH: u32 = 20u;
const S_GLOW: u32 = 21u;
const S_HUESTART: u32 = 22u;
const S_HUEPERLINE: u32 = 23u;
const S_MORPH: u32 = 24u;

const DEG: f32 = 0.017453292;
const TAU: f32 = 6.283185307;

fn sv(i: u32) -> f32 {
  return u.shape[i / 4u][i % 4u];
}

/// Integer hash; identical to hash() in shape.ts so picking matches the picture.
fn ihash(ix: i32, iy: i32, seed: u32) -> u32 {
  var h = (bitcast<u32>(ix) * 0x8da6b343u) ^ (bitcast<u32>(iy) * 0xd8163841u) ^ (seed * 0xcb1ab31fu);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}

/// A lattice corner's slope. `spin` turns each one at its own rate and direction, so hills rise and
/// sink in place.
fn slope(ix: i32, iy: i32, seed: u32, spin: f32) -> vec2f {
  let h = ihash(ix, iy, seed);
  let rate = (0.6 + f32(h & 255u) / 320.0) * select(-1.0, 1.0, (h & 256u) == 0u);
  let a = f32(h) * (TAU / 4294967296.0) + spin * rate;
  return vec2f(cos(a), sin(a));
}

/// Gradient noise with a quintic fade (C2-smooth, so contours never crease). Roughly -1..1.
fn gnoise(p: vec2f, seed: u32, spin: f32) -> f32 {
  let i = vec2i(floor(p));
  let f = p - floor(p);
  let g00 = dot(slope(i.x, i.y, seed, spin), f);
  let g10 = dot(slope(i.x + 1, i.y, seed, spin), f - vec2f(1.0, 0.0));
  let g01 = dot(slope(i.x, i.y + 1, seed, spin), f - vec2f(0.0, 1.0));
  let g11 = dot(slope(i.x + 1, i.y + 1, seed, spin), f - vec2f(1.0, 1.0));
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return 1.4 * mix(mix(g00, g10, w.x), mix(g01, g11, w.x), w.y);
}

fn fbm(p0: vec2f, octaves: u32, gain: f32, seed: u32, spin: f32) -> f32 {
  let c = cos(0.6);
  let s = sin(0.6);
  var p = p0;
  var sum = 0.0;
  var amp = 1.0;
  var norm = 0.0;
  for (var i = 0u; i < octaves; i++) {
    sum += amp * gnoise(p, seed + i, spin);
    norm += amp;
    amp *= gain;
    p = vec2f(c * p.x - s * p.y, s * p.x + c * p.y) * 2.03;
  }
  return sum / norm;
}

/// The analytic land: height z over the x/y plane. Mirrors shapeHeight() in shape.ts.
fn shapeHeight(x: f32, y: f32) -> f32 {
  let t = u.frame.z;
  let seed = u32(sv(S_SEED));
  // Undulations: smooth fractal noise, stretched along a direction and gently swirled.
  let ca = cos(sv(S_UNDANGLE) * DEG);
  let sa = sin(sv(S_UNDANGLE) * DEG);
  var q = vec2f((ca * x + sa * y) / (sv(S_UNDSCALE) * sv(S_UNDSTRETCH)), (-sa * x + ca * y) / sv(S_UNDSCALE))
        + t * sv(S_DRIFT) * vec2f(0.02, 0.013);
  let warp = vec2f(fbm(q * 0.5 + vec2f(5.2, 1.3), 2u, 0.5, seed + 50u, 0.0), fbm(q * 0.5 + vec2f(1.7, 9.2), 2u, 0.5, seed + 80u, 0.0));
  q += sv(S_UNDWARP) * warp;
  let und = sv(S_UNDAMP) * fbm(q, 5u, sv(S_UNDROUGH), seed, t * sv(S_MORPH));
  // Ridge: a broad raised band across the whole plane.
  let ra = sv(S_RIDGEANGLE) * DEG;
  let d = (sin(ra) * x - cos(ra) * y + sv(S_RIDGEOFFSET)) / sv(S_RIDGEWIDTH);
  let ridge = sv(S_RIDGEAMP) * exp(-d * d);
  let b = vec2f(x, y) / 100.0;
  let plane = sv(S_TILTX) * x + sv(S_TILTY) * y + sv(S_BENDX) * b.x * b.x + sv(S_BENDY) * b.y * b.y;
  return sv(S_BASE) + und + ridge + plane;
}

fn hmLoad(i: i32, j: i32) -> f32 {
  let n = i32(HEIGHTMAP_SIZE) - 1;
  return textureLoad(heightmap, vec2i(clamp(i, 0, n), clamp(j, 0, n)), 0).r;
}

fn catmull(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
  return p1 + 0.5 * t * (p2 - p0 + t * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + t * (3.0 * (p1 - p2) + p3 - p0)));
}

/// Sculpted offset, bicubic so brush strokes stay smooth (bilinear would crease the contours).
fn sculpt(x: f32, y: f32) -> f32 {
  let uv = (vec2f(x / sv(S_SIZEX), y / sv(S_SIZEY)) + 0.5) * f32(HEIGHTMAP_SIZE - 1u);
  let b = vec2i(floor(uv));
  let f = uv - floor(uv);
  var rows: array<f32, 4>;
  for (var j = 0; j < 4; j++) {
    let r = b.y + j - 1;
    rows[j] = catmull(hmLoad(b.x - 1, r), hmLoad(b.x, r), hmLoad(b.x + 1, r), hmLoad(b.x + 2, r), f.x);
  }
  return catmull(rows[0], rows[1], rows[2], rows[3], f.y);
}

fn terrain(x: f32, y: f32) -> f32 {
  return shapeHeight(x, y) + sculpt(x, y);
}

// ---------- baked height ----------
// Each frame the bake pass evaluates the land once per texel of a BAKE_X x BAKE_Y float texture;
// the mesh and the contours read it back bicubically (C1, so contours don't crease) instead of
// re-running the noise per vertex and per pixel. Texels sit on nodes spanning the plane edge to
// edge: texel i is at x = (i / (BAKE_X - 1) - 0.5) * sizeX.

fn bakedLoad(i: i32, j: i32) -> f32 {
  return textureLoad(baked, vec2i(clamp(i, 0, i32(BAKE_X) - 1), clamp(j, 0, i32(BAKE_Y) - 1)), 0).r;
}

fn heightAt(x: f32, y: f32) -> f32 {
  let uv = (vec2f(x / sv(S_SIZEX), y / sv(S_SIZEY)) + 0.5) * vec2f(f32(BAKE_X - 1u), f32(BAKE_Y - 1u));
  let b = vec2i(floor(uv));
  let f = uv - floor(uv);
  var rows: array<f32, 4>;
  for (var j = 0; j < 4; j++) {
    let r = b.y + j - 1;
    rows[j] = catmull(bakedLoad(b.x - 1, r), bakedLoad(b.x, r), bakedLoad(b.x + 1, r), bakedLoad(b.x + 2, r), f.x);
  }
  return catmull(rows[0], rows[1], rows[2], rows[3], f.y);
}

/// A pastel spectrum: hue 0 red, 0.33 green, 0.66 blue, wrapping. The mix toward white sets how pastel.
fn palette(h: f32) -> vec3f {
  let k = fract(h) * 6.0;
  let rgb = clamp(abs(fract(vec3f(k / 6.0) + vec3f(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0));
  let c = rgb * rgb * (3.0 - 2.0 * rgb);
  return mix(vec3f(1.0), c, 0.68);
}

// ---------- mesh ----------

struct MeshOut {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) dent: f32,
};

@vertex
fn vsMesh(@builtin(vertex_index) vi: u32) -> MeshOut {
  let quad = vi / 6u;
  let corner = vi % 6u;
  // Two triangles per quad: (0,0) (1,0) (0,1) / (0,1) (1,0) (1,1).
  var offs = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u));
  let cell = vec2u(quad % GRID_X, quad / GRID_X) + offs[corner];
  let x = (f32(cell.x) / f32(GRID_X) - 0.5) * sv(S_SIZEX);
  let y = (f32(cell.y) / f32(GRID_Y) - 0.5) * sv(S_SIZEY);
  var p = vec3f(x, y, heightAt(x, y));

  // A gentle dent under the pointer, measured on screen so it always sits under the cursor.
  let clip0 = u.viewProj * vec4f(p, 1.0);
  let ndc = clip0.xy / max(clip0.w, 0.01);
  let d = (ndc - u.pointer.xy) * vec2f(u.pointer.w, 1.0);
  let dent = u.pointer.z * 2.0 * sv(S_BAND) * exp(-dot(d, d) / 0.02);
  p.z -= dent;

  var out: MeshOut;
  out.pos = u.viewProj * vec4f(p, 1.0);
  out.world = p;
  out.dent = dent;
  return out;
}

@fragment
fn fsMesh(in: MeshOut) -> @location(0) vec4f {
  let h = heightAt(in.world.x, in.world.y) - in.dent;
  let band = h / sv(S_BAND);
  let w = max(fwidth(band), 1e-4);               // band units per pixel
  let f = fract(band);
  let px = min(f, 1.0 - f) / w;                   // distance to the nearest line, in pixels
  let k = u.camPos.w;                             // keeps lines the same size on dense screens
  let half = 0.5 * sv(S_LINEWIDTH) * k;
  let core = 1.0 - smoothstep(half - 0.5, half + 0.6, px);
  let glow = sv(S_GLOW) * (0.35 * exp(-px / k * 0.5) + 0.12 * exp(-px / k * 0.12));
  // Where lines crowd closer than a few pixels, dim them so they don't shimmer into a solid sheet.
  let legible = mix(1.0, 0.35, smoothstep(0.15, 0.5, w * k));
  // Colour comes only from which contour this is (its z level), so each line is one colour.
  let hue = sv(S_HUESTART) + round(band) * sv(S_HUEPERLINE);
  var col = vec3f(0.044, 0.048, 0.064) + palette(hue) * (core * 1.3 + glow) * legible;
  // Editor brush ring.
  if (u.brush.w > 0.5) {
    let r = distance(in.world.xy, u.brush.xy);
    let rw = max(fwidth(r), 1e-4);
    col += vec3f(1.0) * 0.8 * (1.0 - smoothstep(0.0, 1.5 * rw, abs(r - u.brush.z)));
  }
  col = col / (1.0 + col * 0.35);
  return vec4f(col * u.frame.w, 1.0);
}

// ---------- bake ----------

@vertex
fn vsBake(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}

/// One texel of the baked height (r32float target).
@fragment
fn fsBake(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let i = floor(pos.xy);
  let x = (i.x / f32(BAKE_X - 1u) - 0.5) * sv(S_SIZEX);
  let y = (i.y / f32(BAKE_Y - 1u) - 0.5) * sv(S_SIZEY);
  return vec4f(terrain(x, y), 0.0, 0.0, 1.0);
}

// ---------- sky ----------

struct SkyOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsSky(@builtin(vertex_index) i: u32) -> SkyOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  var out: SkyOut;
  out.pos = vec4f(p, 1.0, 1.0);
  out.uv = p;
  return out;
}

@fragment
fn fsSky(in: SkyOut) -> @location(0) vec4f {
  let uv = in.uv;
  var col = vec3f(0.043, 0.047, 0.063);
  col *= 1.0 - 0.15 * dot(uv, uv) * 0.5;
  return vec4f(col * u.frame.w, 1.0);
}
