/**
 * Everything that defines the terrain and how it's framed. The site loads this from
 * public/terrain.json (written by the /editor page); DEFAULT_DOC is the fallback.
 *
 * terrainHeight() mirrors terrain() in terrain.wgsl. The editor uses it to find where the cursor
 * meets the land, so keep the two in step.
 */

export type Vec3 = [number, number, number];

export interface CameraState {
  eye: Vec3;
  target: Vec3;
  /** Focal length for a screen half-height of 1 (bigger = narrower lens). */
  focal: number;
}

export interface Shape {
  crestX: number;
  crestZ: number;
  crestAmp: number;
  crestRx: number;
  crestRz: number;
  summitX: number;
  summitZ: number;
  summitAmp: number;
  summitRx: number;
  summitRz: number;
  riseAmp: number;
  riseX: number;
  riseSoft: number;
  faceSlope: number;
  faceZ: number;
  behindZ: number;
  behindFall: number;
  roll: number;
  base: number;
  band: number;
  climb: number;
  tiltZ: number;
  bendX: number;
  bendXCenter: number;
  bendZ: number;
  bendZCenter: number;
  hueStart: number;
  hueRate: number;
}

/**
 * Shape fields in uniform order: the shader reads them as `u.shape[i / 4][i % 4]` (see SHAPE_* in
 * terrain.wgsl). Labels and ranges drive the editor sliders.
 */
export const SHAPE_FIELDS: { key: keyof Shape; label: string; min: number; max: number; step: number }[] = [
  { key: 'crestX', label: 'Crest x (left/right)', min: -40, max: 60, step: 0.5 },
  { key: 'crestZ', label: 'Crest z (near/far)', min: 0, max: 55, step: 0.5 },
  { key: 'crestAmp', label: 'Crest height', min: -4, max: 16, step: 0.1 },
  { key: 'crestRx', label: 'Crest width', min: 2, max: 40, step: 0.1 },
  { key: 'crestRz', label: 'Crest depth', min: 2, max: 40, step: 0.1 },
  { key: 'summitX', label: 'Summit x', min: -40, max: 60, step: 0.5 },
  { key: 'summitZ', label: 'Summit z', min: 0, max: 55, step: 0.5 },
  { key: 'summitAmp', label: 'Summit height', min: -4, max: 10, step: 0.05 },
  { key: 'summitRx', label: 'Summit width', min: 1, max: 30, step: 0.1 },
  { key: 'summitRz', label: 'Summit depth', min: 1, max: 30, step: 0.1 },
  { key: 'riseAmp', label: 'Left-to-right rise', min: -8, max: 12, step: 0.1 },
  { key: 'riseX', label: 'Rise centre x', min: -40, max: 40, step: 0.5 },
  { key: 'riseSoft', label: 'Rise softness', min: 1, max: 30, step: 0.5 },
  { key: 'faceSlope', label: 'Face slope toward camera', min: -0.5, max: 1, step: 0.005 },
  { key: 'faceZ', label: 'Face starts at z', min: 0, max: 55, step: 0.5 },
  { key: 'behindZ', label: 'Drop-off starts at z', min: 5, max: 62, step: 0.5 },
  { key: 'behindFall', label: 'Drop-off steepness', min: 0, max: 0.5, step: 0.005 },
  { key: 'roll', label: 'Rolling waves', min: 0, max: 3, step: 0.05 },
  { key: 'base', label: 'Overall height', min: -10, max: 10, step: 0.1 },
  { key: 'band', label: 'Line spacing', min: 0.06, max: 1, step: 0.01 },
  { key: 'climb', label: 'Tilt left/right', min: -0.6, max: 0.6, step: 0.005 },
  { key: 'tiltZ', label: 'Tilt near/far', min: -0.6, max: 0.6, step: 0.005 },
  { key: 'bendX', label: 'Bend left–right (+bowl / −dome)', min: -3, max: 3, step: 0.01 },
  { key: 'bendXCenter', label: 'Bend left–right centre', min: -40, max: 60, step: 0.5 },
  { key: 'bendZ', label: 'Bend near–far (+bowl / −dome)', min: -3, max: 3, step: 0.01 },
  { key: 'bendZCenter', label: 'Bend near–far centre', min: 0, max: 55, step: 0.5 },
  { key: 'hueStart', label: 'Colour start', min: 0, max: 1, step: 0.01 },
  { key: 'hueRate', label: 'Colour change along x', min: 0, max: 0.1, step: 0.001 },
];

export interface TerrainDoc {
  version: 1;
  camera: CameraState;
  shape: Shape;
  /** Sculpted offsets on the HEIGHTMAP grid, base64 Float32Array (row-major, z rows). */
  heightmap?: string;
}

/** World-space extents of the mesh and the sculpt height map. */
export const EXTENT = { xMin: -50, xMax: 72, zMin: -4, zMax: 62 };
/** Mesh resolution (quads). */
export const GRID = { x: 420, z: 280 };
/** Sculpt height-map resolution (texels). */
export const HEIGHTMAP_SIZE = 256;

export const DEFAULT_DOC: TerrainDoc = {
  version: 1,
  camera: { eye: [0, 13.5, -2], target: [2, 3.6, 26], focal: 2 },
  shape: {
    crestX: 6,
    crestZ: 30,
    crestAmp: 6,
    crestRx: 16.12,
    crestRz: 12.65,
    summitX: 5,
    summitZ: 28,
    summitAmp: 1.3,
    summitRx: 6.32,
    summitRz: 5.1,
    riseAmp: 3.2,
    riseX: -6,
    riseSoft: 7,
    faceSlope: 0.16,
    faceZ: 26,
    behindZ: 38,
    behindFall: 0.05,
    roll: 1,
    base: -0.6,
    band: 0.2,
    climb: 0,
    tiltZ: 0,
    bendX: 0,
    bendXCenter: 10,
    bendZ: 0,
    bendZCenter: 20,
    hueStart: 0.3,
    hueRate: 0.024,
  },
};

/** Analytic terrain (no sculpting), matching shapeHeight() in terrain.wgsl (the f3ae496 shape). */
export function shapeHeight(s: Shape, x: number, z: number, t = 0): number {
  const g = (dx: number, dz: number, rx: number, rz: number) => Math.exp(-(dx * dx) / (rx * rx) - (dz * dz) / (rz * rz));
  const crest = s.crestAmp * g(x - s.crestX, z - s.crestZ, s.crestRx, s.crestRz);
  const summit = s.summitAmp * g(x - s.summitX, z - s.summitZ, s.summitRx, s.summitRz);
  const rise = s.riseAmp / (1 + Math.exp(-(x - s.riseX) / s.riseSoft));
  const face = -s.faceSlope * Math.max(0, s.faceZ - z);
  const past = Math.max(0, z - s.behindZ);
  const roll =
    s.roll *
    (0.7 * Math.sin(0.19 * x + 0.11 * z + 0.3 * t) +
      0.45 * Math.sin(-0.14 * x + 0.27 * z + 1.3 - 0.2 * t) +
      0.28 * Math.sin(0.33 * x - 0.09 * z + 2.1 + 0.25 * t) +
      0.16 * Math.sin(0.47 * x + 0.41 * z + 0.7 + 0.15 * t));
  const bx = (x - s.bendXCenter) / 10;
  const bz = (z - s.bendZCenter) / 10;
  const plane = s.climb * x + s.tiltZ * z + s.bendX * bx * bx + s.bendZ * bz * bz;
  return s.base + crest + summit + rise + face + roll + plane - s.behindFall * past * past;
}

/** Shape values packed in uniform order. */
export function packShape(s: Shape): number[] {
  return SHAPE_FIELDS.map((f) => s[f.key]);
}

/** World (x, z) → fractional height-map texel coordinates. */
export function toTexel(x: number, z: number): [number, number] {
  const u = ((x - EXTENT.xMin) / (EXTENT.xMax - EXTENT.xMin)) * (HEIGHTMAP_SIZE - 1);
  const v = ((z - EXTENT.zMin) / (EXTENT.zMax - EXTENT.zMin)) * (HEIGHTMAP_SIZE - 1);
  return [u, v];
}

/** Bilinear sample of the sculpt offsets (good enough for picking). */
export function sampleHeightmap(map: Float32Array, x: number, z: number): number {
  const [u, v] = toTexel(x, z);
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

/** Load the shipped terrain, falling back to the defaults. */
export async function loadTerrainDoc(): Promise<TerrainDoc> {
  try {
    const res = await fetch('/terrain.json', { cache: 'no-cache' });
    if (res.ok) {
      const doc = (await res.json()) as Partial<TerrainDoc>;
      return { ...DEFAULT_DOC, ...doc, camera: { ...DEFAULT_DOC.camera, ...doc.camera }, shape: { ...DEFAULT_DOC.shape, ...doc.shape }, version: 1 };
    }
  } catch {
    /* no file yet */
  }
  return DEFAULT_DOC;
}
