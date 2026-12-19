/**
 * Everything that defines the terrain and how it's framed. The site loads this from
 * public/terrain.json (written by the /editor page); DEFAULT_DOC is the fallback.
 *
 * Coordinates are Z-up: the land is a plane on x/y (centred on the origin, x across, y away from
 * the default camera) and the hills rise in z. Contour lines are lines of equal z.
 *
 * terrainHeight() mirrors terrain() in terrain.wgsl, including the noise hash. The editor uses it
 * to find where the cursor meets the land, so keep the two in step.
 */

export type Vec3 = [number, number, number];

export interface CameraState {
  eye: Vec3;
  target: Vec3;
  /** Focal length for a screen half-height of 1 (bigger = narrower lens). */
  focal: number;
  /** Roll in radians about the view direction; positive turns the picture clockwise. Pages only. */
  roll?: number;
}

export interface Shape {
  sizeX: number;
  sizeY: number;
  base: number;
  undAmp: number;
  undScale: number;
  undRough: number;
  undStretch: number;
  undAngle: number;
  undWarp: number;
  seed: number;
  drift: number;
  ridgeAmp: number;
  ridgeAngle: number;
  ridgeOffset: number;
  ridgeWidth: number;
  tiltX: number;
  tiltY: number;
  bendX: number;
  bendY: number;
  band: number;
  lineWidth: number;
  glow: number;
  hueStart: number;
  huePerLine: number;
  /** How fast hills rise and sink in place (radians/s their slopes turn; 0 = only drift). */
  morph: number;
}

export interface ShapeField {
  key: keyof Shape;
  group: string;
  label: string;
  min: number;
  max: number;
  step: number;
}

/**
 * Shape fields in uniform order: the shader reads them as `u.shape[i / 4][i % 4]` (see S_* in
 * terrain.wgsl). Groups, labels and ranges drive the editor sliders.
 */
export const SHAPE_FIELDS: ShapeField[] = [
  { key: 'sizeX', group: 'Plane', label: 'Width (x)', min: 50, max: 1500, step: 10 },
  { key: 'sizeY', group: 'Plane', label: 'Depth (y)', min: 50, max: 1500, step: 10 },
  { key: 'base', group: 'Plane', label: 'Overall height', min: -60, max: 60, step: 0.5 },
  { key: 'undAmp', group: 'Undulations', label: 'Height', min: 0, max: 60, step: 0.5 },
  { key: 'undScale', group: 'Undulations', label: 'Size of hills', min: 10, max: 400, step: 1 },
  { key: 'undRough', group: 'Undulations', label: 'Detail (small bumps)', min: 0, max: 0.8, step: 0.01 },
  { key: 'undStretch', group: 'Undulations', label: 'Stretch', min: 0.25, max: 4, step: 0.05 },
  { key: 'undAngle', group: 'Undulations', label: 'Stretch direction (°)', min: -90, max: 90, step: 1 },
  { key: 'undWarp', group: 'Undulations', label: 'Swirl', min: 0, max: 3, step: 0.05 },
  { key: 'seed', group: 'Undulations', label: 'Variation (seed)', min: 0, max: 99, step: 1 },
  { key: 'drift', group: 'Undulations', label: 'Drift speed', min: 0, max: 3, step: 0.05 },
  { key: 'ridgeAmp', group: 'Ridge', label: 'Height', min: -40, max: 80, step: 0.5 },
  { key: 'ridgeAngle', group: 'Ridge', label: 'Direction (°)', min: -90, max: 90, step: 1 },
  { key: 'ridgeOffset', group: 'Ridge', label: 'Position', min: -400, max: 400, step: 1 },
  { key: 'ridgeWidth', group: 'Ridge', label: 'Width', min: 5, max: 400, step: 1 },
  { key: 'tiltX', group: 'Tilt and bend', label: 'Tilt along x', min: -0.5, max: 0.5, step: 0.005 },
  { key: 'tiltY', group: 'Tilt and bend', label: 'Tilt along y', min: -0.5, max: 0.5, step: 0.005 },
  { key: 'bendX', group: 'Tilt and bend', label: 'Bend along x (+bowl / −dome)', min: -60, max: 60, step: 0.5 },
  { key: 'bendY', group: 'Tilt and bend', label: 'Bend along y (+bowl / −dome)', min: -60, max: 60, step: 0.5 },
  { key: 'band', group: 'Lines', label: 'Height between lines', min: 0.1, max: 10, step: 0.05 },
  { key: 'lineWidth', group: 'Lines', label: 'Thickness (px)', min: 0.5, max: 5, step: 0.1 },
  { key: 'glow', group: 'Lines', label: 'Glow', min: 0, max: 2, step: 0.05 },
  { key: 'hueStart', group: 'Lines', label: 'Colour of the line at z = 0', min: 0, max: 1, step: 0.01 },
  { key: 'huePerLine', group: 'Lines', label: 'Colour change per line', min: -0.25, max: 0.25, step: 0.002 },
  // Last because the order is the uniform order; the editor still lists it under its group.
  { key: 'morph', group: 'Undulations', label: 'Rise and fall speed', min: 0, max: 1.5, step: 0.01 },
];

export interface TerrainDoc {
  version: 2;
  camera: CameraState;
  shape: Shape;
  /** Sculpted offsets over the plane, HEIGHTMAP_SIZE² base64 Float32Array (row-major, y rows). */
  heightmap?: string;
}

/** Mesh resolution (quads). Contours are computed per pixel, so this only shapes the silhouette. */
export const GRID = { x: 640, y: 640 };
/** Sculpt height-map resolution (texels), stretched over the whole plane. */
export const HEIGHTMAP_SIZE = 256;

export const DEFAULT_DOC: TerrainDoc = {
  version: 2,
  camera: { eye: [-40, -260, 55], target: [30, 20, 10], focal: 2.1 },
  shape: {
    sizeX: 600,
    sizeY: 600,
    base: -6,
    undAmp: 9,
    undScale: 170,
    undRough: 0.3,
    undStretch: 1.6,
    undAngle: 10,
    undWarp: 0.5,
    seed: 7,
    drift: 0.4,
    ridgeAmp: 30,
    ridgeAngle: 20,
    ridgeOffset: 10,
    ridgeWidth: 110,
    tiltX: 0.07,
    tiltY: 0.02,
    bendX: 0,
    bendY: 0,
    band: 1.6,
    lineWidth: 1.4,
    glow: 0.8,
    hueStart: 0.85,
    huePerLine: 0.04,
    morph: 0.3,
  },
};

// ---------- noise (mirrors terrain.wgsl exactly) ----------

function hash(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix | 0, 0x8da6b343) ^ Math.imul(iy | 0, 0xd8163841) ^ Math.imul(seed | 0, 0xcb1ab31f)) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

/**
 * 2D gradient noise with a quintic fade (C2-smooth, so contours don't crease). Roughly −1..1.
 * `spin` turns each lattice slope, at its own rate and direction, so hills rise and sink in place.
 */
function gnoise(x: number, y: number, seed: number, spin: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const g = (cx: number, cy: number) => {
    const h = hash(ix + cx, iy + cy, seed);
    const rate = (0.6 + (h & 255) / 320) * ((h & 256) === 0 ? 1 : -1);
    const a = (h / 4294967296) * Math.PI * 2 + spin * rate;
    return Math.cos(a) * (fx - cx) + Math.sin(a) * (fy - cy);
  };
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = g(0, 0) + (g(1, 0) - g(0, 0)) * ux;
  const b = g(0, 1) + (g(1, 1) - g(0, 1)) * ux;
  return 1.4 * (a + (b - a) * uy);
}

const OCT_C = Math.cos(0.6);
const OCT_S = Math.sin(0.6);

/** Fractal sum, each octave rotated a little so the grid never lines up. Normalised to ~−1..1. */
function fbm(x: number, y: number, octaves: number, gain: number, seed: number, spin = 0): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * gnoise(x, y, seed + i, spin);
    norm += amp;
    amp *= gain;
    const nx = (OCT_C * x - OCT_S * y) * 2.03;
    const ny = (OCT_S * x + OCT_C * y) * 2.03;
    x = nx;
    y = ny;
  }
  return sum / norm;
}

const DEG = Math.PI / 180;

/** Analytic terrain height z at (x, y), no sculpting. Mirrors shapeHeight() in terrain.wgsl. */
export function shapeHeight(s: Shape, x: number, y: number, t = 0): number {
  // Undulations: smooth fractal noise, stretched along a direction and gently swirled.
  const ca = Math.cos(s.undAngle * DEG);
  const sa = Math.sin(s.undAngle * DEG);
  let qx = (ca * x + sa * y) / (s.undScale * s.undStretch) + t * s.drift * 0.02;
  let qy = (-sa * x + ca * y) / s.undScale + t * s.drift * 0.013;
  const wx = fbm(qx * 0.5 + 5.2, qy * 0.5 + 1.3, 2, 0.5, s.seed + 50);
  const wy = fbm(qx * 0.5 + 1.7, qy * 0.5 + 9.2, 2, 0.5, s.seed + 80);
  qx += s.undWarp * wx;
  qy += s.undWarp * wy;
  const und = s.undAmp * fbm(qx, qy, 5, s.undRough, s.seed, t * s.morph);

  // Ridge: a broad raised band across the whole plane.
  const ra = s.ridgeAngle * DEG;
  const d = (Math.sin(ra) * x - Math.cos(ra) * y + s.ridgeOffset) / s.ridgeWidth;
  const ridge = s.ridgeAmp * Math.exp(-d * d);

  const bx = x / 100;
  const by = y / 100;
  const plane = s.tiltX * x + s.tiltY * y + s.bendX * bx * bx + s.bendY * by * by;
  return s.base + und + ridge + plane;
}

/** Shape values packed in uniform order. */
export function packShape(s: Shape): number[] {
  return SHAPE_FIELDS.map((f) => s[f.key]);
}

/** World (x, y) → fractional height-map texel coordinates. */
export function toTexel(s: Shape, x: number, y: number): [number, number] {
  const u = (x / s.sizeX + 0.5) * (HEIGHTMAP_SIZE - 1);
  const v = (y / s.sizeY + 0.5) * (HEIGHTMAP_SIZE - 1);
  return [u, v];
}

/** Texel → world (x, y). */
export function fromTexel(s: Shape, u: number, v: number): [number, number] {
  return [(u / (HEIGHTMAP_SIZE - 1) - 0.5) * s.sizeX, (v / (HEIGHTMAP_SIZE - 1) - 0.5) * s.sizeY];
}

/** Bilinear sample of the sculpt offsets (good enough for picking). */
export function sampleHeightmap(s: Shape, map: Float32Array, x: number, y: number): number {
  const [u, v] = toTexel(s, x, y);
  if (u < 0 || v < 0 || u > HEIGHTMAP_SIZE - 1 || v > HEIGHTMAP_SIZE - 1) return 0;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const at = (a: number, b: number) => map[Math.min(b, HEIGHTMAP_SIZE - 1) * HEIGHTMAP_SIZE + Math.min(a, HEIGHTMAP_SIZE - 1)];
  return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
}

export function encodeHeightmap(map: Float32Array): string {
  const bytes = new Uint8Array(map.buffer, map.byteOffset, map.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function decodeHeightmap(b64: string | undefined): Float32Array<ArrayBuffer> {
  const out = new Float32Array(HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
  if (!b64) return out;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length === out.byteLength) out.set(new Float32Array(bytes.buffer));
  return out;
}

/** Fill a partial doc from the defaults. Version-1 docs (the old Y-up model) are ignored. */
export function normalizeDoc(d: Partial<TerrainDoc> | null | undefined): TerrainDoc {
  if (!d || d.version !== 2) return DEFAULT_DOC;
  return { ...DEFAULT_DOC, ...d, camera: { ...DEFAULT_DOC.camera, ...d.camera }, shape: { ...DEFAULT_DOC.shape, ...d.shape }, version: 2 };
}

/** Load the shipped terrain, falling back to the defaults. */
export async function loadTerrainDoc(): Promise<TerrainDoc> {
  try {
    const res = await fetch('/terrain.json', { cache: 'no-cache' });
    if (res.ok) return normalizeDoc((await res.json()) as Partial<TerrainDoc>);
  } catch {
    /* no file yet */
  }
  return DEFAULT_DOC;
}
