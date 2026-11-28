// Raymarched terrain seen side-on, drawn as glowing topographic contour lines on black: no
// shaded surface, just the lines (bunching up toward the crest with perspective), each shifting
// through the palette along its length, with a soft haze behind the ridge. The ridge silhouette
// runs from ~20% up the left edge to ~80% up the right edge; the top-left stays empty night.
// The pointer presses a soft dent into the land.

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

const FOCAL: f32 = 1.6;   // ray z for a screen half-height of 1
const RIDGE_Z: f32 = 14.0;

fn aspect() -> f32 {
  return u.resolution.x / u.resolution.y;
}

/// Ridge height (world y) at world x, chosen so the crest projects onto the target silhouette:
/// 20% up the screen at the left edge, rising to 80% at the right.
fn ridgeY(x: f32) -> f32 {
  let screenX = x * FOCAL / RIDGE_Z;
  let s = clamp(screenX / aspect() * 0.5 + 0.5, -0.5, 1.5);
  let v = 0.2 + 0.6 * s;
  return (v * 2.0 - 1.0) * RIDGE_Z / FOCAL;
}

/// Soft dent under the pointer, measured where the point lands on screen so it always sits under
/// the cursor regardless of depth.
fn dent(p: vec3f) -> f32 {
  let onScreen = p.xy * FOCAL / max(p.z, 0.5);
  let d = onScreen - u.pointer;
  return u.press * 1.4 * exp(-dot(d, d) / 0.035) * (p.z / RIDGE_Z);
}

fn terrain(x: f32, z: f32) -> f32 {
  let t = u.time * 0.05;
  let base = ridgeY(x);
  let front = max(0.0, RIDGE_Z - z) * 0.5;      // the visible face falls toward the camera
  let back = max(0.0, z - RIDGE_Z) * 1.8;       // and drops away steeply behind the crest
  let hills = (fbm(vec2f(x, z) * 0.13 + vec2f(t, -t * 0.6)) - 0.5) * 3.2;
  let swell = sin(x * 0.16 + u.time * 0.22) * 0.4 + sin(z * 0.21 - u.time * 0.17) * 0.35;
  return base - front - back + hills + swell;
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
  let rd = normalize(vec3f(uv, FOCAL));

  var t = 0.5;
  var hit = false;
  for (var i = 0; i < 150; i++) {
    let p = rd * t;
    let d = p.y - height(p);
    if (d < 0.002 * t) {
      hit = true;
      break;
    }
    t += max(0.02, d * 0.42);
    if (t > 70.0) {
      break;
    }
  }

  // Night sky, with a soft drifting haze hugging the right side of the ridge.
  var col = vec3f(0.010, 0.011, 0.016);
  let crest = (ridgeY(uv.x * RIDGE_Z / FOCAL) * FOCAL / RIDGE_Z);
  let above = uv.y - crest;
  let mist = fbm(uv * vec2f(1.6, 3.0) + vec2f(u.time * 0.03, 0.0));
  let haze = smoothstep(0.55, -0.05, above) * smoothstep(-0.1, 0.9, uv.x / aspect() + 0.3) * mist;
  col += vec3f(0.11, 0.115, 0.13) * haze * 0.55;

  // Derivatives need uniform control flow, so evaluate the contour field for every pixel.
  let p = rd * t;
  let h = terrain(p.x, p.z);
  let band = h / 0.26;
  let w = max(fwidth(band), 0.0008);
  let f = fract(band);
  let dist = min(f, 1.0 - f) / w;               // distance to the nearest line, in pixels-ish
  let core = 1.0 - smoothstep(0.35, 1.25, dist);
  let glow = exp(-dist * 0.28) * 0.55;
  // Colour runs along each line (mostly with x), drifting slowly over time.
  let hue = p.x * 0.022 - band * 0.012 + u.time * 0.015;
  let tint = palette(hue);

  if (hit) {
    // Lines fade into the distance and soften where they crowd together near the crest.
    let fade = exp(-t * 0.038);
    let crowd = clamp(1.0 / (w * 6.0), 0.25, 1.0);
    var land = vec3f(0.006, 0.006, 0.010);
    land += tint * (core * 1.15 + glow) * fade * crowd;
    // A faint lift right at the crest so the ridge reads against the haze.
    col = land + col * 0.25 * smoothstep(0.08, 0.0, -above);
  }

  col *= 1.0 - 0.22 * dot(uv * 0.5, uv * 0.5);
  col += (hash2(frag.xy + fract(u.time)) - 0.5) * 0.01;
  return vec4f(col * u.reveal, 1.0);
}
