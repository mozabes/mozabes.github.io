// A big rounded hill with softer undulations (a knee under a blanket), seen from above and in front,
// drawn as glowing topographic contour lines on black. Colour runs along each line.
//
// Shape parameters and the sculpted height map come from public/terrain.json (made in /editor).
// Mesh/height-map constants (X_MIN…, GRID_X…, HEIGHTMAP_SIZE) are prepended from shape.ts.
//
// Rendered as a displaced grid mesh with 4× MSAA rather than raymarched: every pixel knows its exact
// position on the land, so the contour height is exact and the lines stay smooth. The contour is
// evaluated from the analytic terrain function in the fragment shader, not interpolated from the
// mesh, so lines don't kink at triangle edges.

struct Uniforms {
  viewProj: mat4x4f,
  camPos: vec4f,
  /// resolution.xy, time, reveal (0..1 fade-in)
  frame: vec4f,
  /// pointer in NDC (x, y), press (0..1), aspect
  pointer: vec4f,
  /// hillX, hillZ, hillAmp, hillRx
  shapeA: vec4f,
  /// hillRz, hillRound, folds, foldCount
  shapeB: vec4f,
  /// roll, dome, climb, band
  shapeC: vec4f,
  /// tiltZ, bendX, bendXCenter, bendZ
  shapeD: vec4f,
  /// bendZCenter, colorCycle, colorOffset, unused
  shapeE: vec4f,
  /// editor brush ring: x, z, radius, visible (0/1)
  brush: vec4f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
/// Sculpted height offsets over the mesh extents (EXTENT / HEIGHTMAP_SIZE from shape.ts).
@group(0) @binding(1) var heightmap: texture_2d<f32>;

// ---------- terrain ----------

fn gauss(dx: f32, dz: f32, rx: f32, rz: f32) -> f32 {
  return exp(-(dx * dx) / (rx * rx) - (dz * dz) / (rz * rz));
}

/// The analytic land. Mirrors shapeHeight() in shape.ts: a knee under a blanket — one big rounded
/// hill, soft folds down its flanks, small rolling undulations, and the whole landscape curving
/// gently away from the hill so the distance sinks out of view.
fn shapeHeight(x: f32, z: f32) -> f32 {
  let t = u.frame.z;
  let dx = x - u.shapeA.x;
  let dz = z - u.shapeA.y;
  let q = (dx / u.shapeA.w) * (dx / u.shapeA.w) + (dz / u.shapeB.x) * (dz / u.shapeB.x);
  let hill = u.shapeA.z * (u.shapeB.y * exp(-q) + (1.0 - u.shapeB.y) / (1.0 + q));
  let r = sqrt(dx * dx + dz * dz);
  let theta = atan2(dz, dx);
  let ring = u.shapeA.w;
  let folds = u.shapeB.z * sin(theta * round(u.shapeB.w) + r * 0.12 + 0.6)
            * exp(-((r - ring) * (r - ring)) / (ring * ring * 0.55))
            * clamp((r - ring * 0.35) / (ring * 0.5), 0.0, 1.0);
  // Smooth layered waves (no grid-based noise: its creases show up as stray lines in contours).
  let roll = u.shapeC.x * (0.70 * sin(0.19 * x + 0.11 * z + 0.30 * t)
           + 0.45 * sin(-0.14 * x + 0.27 * z + 1.3 - 0.20 * t)
           + 0.28 * sin(0.33 * x - 0.09 * z + 2.1 + 0.25 * t)
           + 0.16 * sin(0.47 * x + 0.41 * z + 0.7 + 0.15 * t));
  let bx = (x - u.shapeD.z) / 10.0;
  let bz = (z - u.shapeE.x) / 10.0;
  let plane = u.shapeC.z * x + u.shapeD.x * z + u.shapeD.y * bx * bx + u.shapeD.w * bz * bz;
  return hill + folds + roll + plane - u.shapeC.y * (dx * dx + dz * dz);
}

fn hmLoad(i: i32, j: i32) -> f32 {
  let n = i32(HEIGHTMAP_SIZE) - 1;
  return textureLoad(heightmap, vec2i(clamp(i, 0, n), clamp(j, 0, n)), 0).r;
}

fn catmull(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
  return p1 + 0.5 * t * (p2 - p0 + t * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + t * (3.0 * (p1 - p2) + p3 - p0)));
}

/// Sculpted offset, bicubic so brush strokes stay smooth (bilinear would crease the contours).
fn sculpt(x: f32, z: f32) -> f32 {
  let uv = vec2f((x - X_MIN) / (X_MAX - X_MIN), (z - Z_MIN) / (Z_MAX - Z_MIN)) * f32(HEIGHTMAP_SIZE - 1u);
  let b = vec2i(floor(uv));
  let f = uv - floor(uv);
  var rows: array<f32, 4>;
  for (var j = 0; j < 4; j++) {
    let y = b.y + j - 1;
    rows[j] = catmull(hmLoad(b.x - 1, y), hmLoad(b.x, y), hmLoad(b.x + 1, y), hmLoad(b.x + 2, y), f.x);
  }
  return catmull(rows[0], rows[1], rows[2], rows[3], f.y);
}

fn terrain(x: f32, z: f32) -> f32 {
  return shapeHeight(x, z) + sculpt(x, z);
}

// Blue → purple → pink → yellow → green, looping.
fn palette(s: f32) -> vec3f {
  var cols = array<vec3f, 5>(
    vec3f(0.22, 0.56, 1.00), // blue
    vec3f(0.62, 0.36, 1.00), // purple
    vec3f(1.00, 0.34, 0.70), // pink
    vec3f(1.00, 0.84, 0.32), // yellow
    vec3f(0.42, 1.00, 0.55), // green
  );
  let x = fract(s) * 5.0;
  let i = u32(floor(x));
  let f = smoothstep(0.0, 1.0, fract(x));
  return mix(cols[i % 5u], cols[(i + 1u) % 5u], f);
}

fn hash2(p: vec2f) -> f32 {
  let q = fract(p * vec2f(123.34, 456.21));
  let r = q + dot(q, q + 45.32);
  return fract(r.x * r.y);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), w.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), w.x), w.y);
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
  let x = mix(X_MIN, X_MAX, f32(cell.x) / f32(GRID_X));
  let z = mix(Z_MIN, Z_MAX, f32(cell.y) / f32(GRID_Z));
  var p = vec3f(x, terrain(x, z), z);

  // A gentle dent under the pointer, measured on screen so it always sits under the cursor.
  let clip0 = u.viewProj * vec4f(p, 1.0);
  let ndc = clip0.xy / max(clip0.w, 0.01);
  let d = (ndc - u.pointer.xy) * vec2f(u.pointer.w, 1.0);
  let dent = u.pointer.z * 0.35 * exp(-dot(d, d) / 0.02);
  p.y -= dent;

  var out: MeshOut;
  out.pos = u.viewProj * vec4f(p, 1.0);
  out.world = p;
  out.dent = dent;
  return out;
}

@fragment
fn fsMesh(in: MeshOut) -> @location(0) vec4f {
  let h = terrain(in.world.x, in.world.z) - in.dent;
  let band = h / u.shapeC.w;
  let w = max(fwidth(band), 1e-4);               // band units per pixel
  let f = fract(band);
  let px = min(f, 1.0 - f) / w;                   // distance to the nearest line, in pixels
  let core = 1.0 - smoothstep(0.35, 1.25, px);
  let glow = 0.45 * exp(-px * 0.45) + 0.18 * exp(-px * 0.1);
  // Where lines crowd closer than a few pixels, dim them a little so they don't shimmer.
  let legible = mix(1.0, 0.45, smoothstep(0.2, 0.6, w));
  // Topographic colouring: each line takes its colour from its height (its band index), so a line
  // is one colour all the way round. No distance fade, so it reads the same zoomed in or out.
  let hue = (round(band) + 0.5) / max(u.shapeE.y, 1.0) + u.shapeE.z;
  var col = vec3f(0.005, 0.005, 0.009) + palette(hue) * (core * 1.4 + glow) * legible;
  // Editor brush ring.
  if (u.brush.w > 0.5) {
    let r = distance(in.world.xz, u.brush.xy);
    let rw = max(fwidth(r), 1e-4);
    col += vec3f(1.0) * 0.8 * (1.0 - smoothstep(0.0, 1.5 * rw, abs(r - u.brush.z)));
  }
  col = col / (1.0 + col * 0.35);
  return vec4f(col * u.frame.w, 1.0);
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
  var col = vec3f(0.010, 0.011, 0.016);
  // A soft drifting haze over the right-hand horizon.
  let t = u.frame.z * 0.02;
  let mist = noise(uv * vec2f(2.2, 4.0) + vec2f(t, 0.0)) * 0.6 + noise(uv * vec2f(5.0, 9.0) - vec2f(t * 1.7, 0.0)) * 0.4;
  let haze = smoothstep(0.75, 0.15, uv.y) * smoothstep(-0.1, 0.9, uv.x) * mist;
  col += vec3f(0.11, 0.115, 0.13) * haze * 0.6;
  col *= 1.0 - 0.15 * dot(uv, uv) * 0.5;
  return vec4f(col * u.frame.w, 1.0);
}
