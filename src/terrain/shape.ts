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
  /** The hill: centre, height and radii (world units). */
  hillX: number;
  hillZ: number;
  hillAmp: number;
  hillRx: number;
  hillRz: number;
  /** 0 = long gentle tails, 1 = rounded dome with a quicker falloff. */
  hillRound: number;
  /** Soft folds draping down the hill's flanks, like a blanket over a knee. */
  folds: number;
  /** How many folds go around the hill (whole number). */
  foldCount: number;
  /** Small rolling undulations everywhere. */
  roll: number;
  /** The whole landscape curves away from the hill, so distance sinks out of view. */
  dome: number;
  /** Tilt left/right (height per unit x) and near/far (per unit z). */
  climb: number;
  tiltZ: number;
  /** Curve of the whole plane across x / along z: + bowl, − dome (height at 10 units from centre). */
  bendX: number;
  bendXCenter: number;
  bendZ: number;
  bendZCenter: number;
  /** Height between contour lines (smaller = denser). */
  band: number;
  /** Colour comes from height: one full blue→purple→pink→yellow→green cycle per this many lines. */
  colorCycle: number;
  /** Where in the palette the lowest lines start (0..1). */
  colorOffset: number;
}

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
  camera: { eye: [-6, 15, -8], target: [6, 2, 24], focal: 1.9 },
  shape: {
    hillX: 18,
    hillZ: 26,
    hillAmp: 8,
    hillRx: 17,
    hillRz: 14,
    hillRound: 0.6,
    folds: 0.75,
    foldCount: 4,
    roll: 0.6,
    dome: 0.006,
    climb: 0,
    tiltZ: 0,
    bendX: 0,
    bendXCenter: 10,
    bendZ: 0,
    bendZCenter: 20,
    band: 0.34,
    colorCycle: 28,
    colorOffset: 0,
  },
};

/** Analytic terrain (no sculpting), matching shapeHeight() in terrain.wgsl. */
export function shapeHeight(s: Shape, x: number, z: number, t = 0): number {
  const dx = x - s.hillX;
  const dz = z - s.hillZ;
  const q = (dx / s.hillRx) ** 2 + (dz / s.hillRz) ** 2;
  const hill = s.hillAmp * (s.hillRound * Math.exp(-q) + (1 - s.hillRound) / (1 + q));
  const r = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);
  const ring = s.hillRx;
  const folds =
    s.folds *
    Math.sin(theta * Math.round(s.foldCount) + r * 0.12 + 0.6) *
    Math.exp(-((r - ring) ** 2) / (ring * ring * 0.55)) *
    Math.min(1, Math.max(0, (r - ring * 0.35) / (ring * 0.5)));
  const roll =
    s.roll *
    (0.7 * Math.sin(0.19 * x + 0.11 * z + 0.3 * t) +
      0.45 * Math.sin(-0.14 * x + 0.27 * z + 1.3 - 0.2 * t) +
      0.28 * Math.sin(0.33 * x - 0.09 * z + 2.1 + 0.25 * t) +
      0.16 * Math.sin(0.47 * x + 0.41 * z + 0.7 + 0.15 * t));
  const bx = (x - s.bendXCenter) / 10;
  const bz = (z - s.bendZCenter) / 10;
  const plane = s.climb * x + s.tiltZ * z + s.bendX * bx * bx + s.bendZ * bz * bz;
  return hill + folds + roll + plane - s.dome * (dx * dx + dz * dz);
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
