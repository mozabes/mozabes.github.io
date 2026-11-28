// Raymarched terrain seen from above and in front, drawn as glowing topographic contour lines on
// black: no shaded surface, just the lines, ringing the summit of a peak and running down its
// slopes, each shifting through the palette along its length, with a soft haze behind. The far
// side drops away so the top-left stays empty night.
// The pointer presses a gentle dent into the land.

struct Uniforms {
  resolution: vec2f,
  time: f32,
  /// 0..1 fade-in of the whole scene.
  reveal: f32,
  /// Pointer in screen space (-aspect..aspect, -1..1, y up).
  pointer: vec2f,
  /// 0..1 depth of the pointer dent (eases in while hovering, out when the pointer leaves).
  press: f32,
  _pad: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4f,
};

@vertex
fn vs(@builtin(vertex_index) i: u32) -> VsOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var out: VsOut;
  out.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

// ---------- noise ----------

fn hash2(p: vec2f) -> f32 {
  let q = fract(p * vec2f(123.34, 456.21));
  let r = q + dot(q, q + 45.32);
  return fract(r.x * r.y);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let a = hash2(i);
  let b = hash2(i + vec2f(1.0, 0.0));
  let c = hash2(i + vec2f(0.0, 1.0));
  let d = hash2(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}

fn fbm(p0: vec2f) -> f32 {
  var p = p0;
  var v = 0.0;
  var a = 0.5;
  let rot = mat2x2f(0.8, -0.6, 0.6, 0.8);
  for (var i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03;
    a *= 0.5;
  }
  return v;
}

// ---------- scene ----------

const FOCAL: f32 = 1.7;

// Camera up and in front of a hill, looking down at it so its contours read as rings.
const CAM_POS: vec3f = vec3f(-1.5, 8.5, -13.0);
const CAM_TARGET: vec3f = vec3f(2.5, 1.2, 8.0);

struct Camera {
  fw: vec3f,
  right: vec3f,
  up: vec3f,
};

fn camera() -> Camera {
  let fw = normalize(CAM_TARGET - CAM_POS);
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), fw));
  return Camera(fw, right, cross(fw, right));
}

fn aspect() -> f32 {
  return u.resolution.x / u.resolution.y;
}

/// Where a world point lands on screen (-aspect..aspect, -1..1).
fn project(p: vec3f) -> vec2f {
  let c = camera();
  let v = p - CAM_POS;
  let z = max(dot(v, c.fw), 0.5);
  return vec2f(dot(v, c.right), dot(v, c.up)) * FOCAL / z;
}

/// A gentle dent under the pointer, measured on screen so it always sits under the cursor.
fn dent(p: vec3f) -> f32 {
  let d = project(p) - u.pointer;
  return u.press * 0.45 * exp(-dot(d, d) / 0.012);
}

/// The land: one main peak right of centre, a shoulder running down to the lower left, slow
/// rolling undulation on top, and everything far behind dropping away so the sky stays clear.
fn terrain(x: f32, z: f32) -> f32 {
  let t = u.time * 0.04;
  let peak = 5.2 * exp(-((x - 3.5) * (x - 3.5) / 34.0 + (z - 9.0) * (z - 9.0) / 26.0));
  let shoulder = 2.4 * exp(-(z - 7.0) * (z - 7.0) / 20.0) * smoothstep(-18.0, 6.0, x);
  let behind = 0.06 * max(0.0, z - 15.0) * max(0.0, z - 15.0);
  let roll = (fbm(vec2f(x, z) * 0.12 + vec2f(t, -t * 0.7)) - 0.5) * 2.2;
  let swell = sin(x * 0.17 + u.time * 0.2) * 0.25 + sin(z * 0.23 - u.time * 0.15) * 0.25;
  return -1.6 + peak + shoulder + roll + swell - behind;
}

fn height(p: vec3f) -> f32 {
  return terrain(p.x, p.z) - dent(p);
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

@fragment
fn fs(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  let res = u.resolution;
  let uv = vec2f(frag.x - 0.5 * res.x, 0.5 * res.y - frag.y) / (0.5 * res.y);
  let cam = camera();
  let rd = normalize(cam.fw * FOCAL + cam.right * uv.x + cam.up * uv.y);

  var t = 0.5;
  var hit = false;
  for (var i = 0; i < 160; i++) {
    let p = CAM_POS + rd * t;
    let d = p.y - height(p);
    if (d < 0.0015 * t) {
      hit = true;
      break;
    }
    t += max(0.015, d * 0.5);
    if (t > 80.0) {
      break;
    }
  }

  // Night sky with a soft drifting haze sitting just above the land on the right.
  var col = vec3f(0.010, 0.011, 0.016);
  let mist = fbm(uv * vec2f(1.4, 2.6) + vec2f(u.time * 0.025, 0.0));
  let haze = smoothstep(0.85, 0.05, uv.y) * smoothstep(-0.2, 0.9, uv.x / aspect() + 0.25) * mist;
  col += vec3f(0.10, 0.105, 0.12) * haze * 0.5;

  // Contour field, evaluated for every pixel (derivatives need uniform control flow).
  let p = CAM_POS + rd * t;
  let h = terrain(p.x, p.z);
  let band = h / 0.22;
  let w = max(fwidth(band), 1e-4);              // band units per pixel
  let f = fract(band);
  let px = min(f, 1.0 - f) / w;                  // distance to the nearest line, in pixels
  // A core at least ~1.6px wide with smooth edges, plus a wide soft glow.
  let core = 1.0 - smoothstep(0.5, 1.6, px);
  let glow = 0.55 * exp(-px * 0.35) + 0.25 * exp(-px * 0.08);
  // Where lines crowd closer than ~3px they can't be drawn cleanly: fade them out.
  let legible = 1.0 - smoothstep(0.18, 0.45, w);
  let hue = p.x * 0.028 + p.z * 0.012 - band * 0.006 + u.time * 0.015;
  let tint = palette(hue);

  if (hit) {
    let fade = exp(-max(t - 8.0, 0.0) * 0.04);
    var land = vec3f(0.005, 0.005, 0.009);
    land += tint * (core * 1.4 + glow) * fade * legible;
    col = land + col * 0.2;
  }

  col *= 1.0 - 0.22 * dot(uv * 0.5, uv * 0.5);
  // Soft tone-map so stacked glow saturates gracefully instead of clipping.
  col = col / (1.0 + col * 0.35);
  col += (hash2(frag.xy + fract(u.time)) - 0.5) * 0.008;
  return vec4f(col * u.reveal, 1.0);
}
