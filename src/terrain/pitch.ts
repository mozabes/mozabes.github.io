import { multiply, perspective, viewOf } from './camera';
import { sampleHeightmap, shapeHeight, type CameraState, type Shape, type Vec3 } from './shape';

/**
 * Tip the camera up by `theta` radians about its own right axis (the land swings down), after
 * turning it by `yaw` about world z, and roll it by `roll` (positive turns the picture clockwise).
 */
export function pitched(c: CameraState, theta: number, yaw = 0, roll = 0): CameraState {
  if (theta === 0 && yaw === 0 && roll === 0) return c;
  const d0: Vec3 = [c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]];
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const d: Vec3 = [d0[0] * cy - d0[1] * sy, d0[0] * sy + d0[1] * cy, d0[2]];
  const dist = Math.hypot(...d);
  const f = d.map((v) => v / dist) as Vec3;
  const r = norm(cross(f, [0, 0, 1]));
  const u = cross(r, f);
  const cs = Math.cos(theta);
  const sn = Math.sin(theta);
  const f2: Vec3 = [f[0] * cs + u[0] * sn, f[1] * cs + u[1] * sn, f[2] * cs + u[2] * sn];
  return { ...c, target: [c.eye[0] + f2[0] * dist, c.eye[1] + f2[1] * dist, c.eye[2] + f2[2] * dist], roll };
}

/** A coarse grid of points on the land (heights at t = 0), for finding where it sits on screen. */
export function landPoints(s: Shape, map: Float32Array, n = 48): Vec3[] {
  const pts: Vec3[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * s.sizeX;
      const y = (j / n - 0.5) * s.sizeY;
      pts.push([x, y, shapeHeight(s, x, y, 0) + sampleHeightmap(s, map, x, y)]);
    }
  }
  return pts;
}

/** Where the land's top edge should sit on the pages, in NDC y at the screen's left and right edges. */
export interface LowerLine {
  left: number;
  right: number;
}

/**
 * How far the land pokes above the line (NDC y; ≤ 0 means it's entirely below). Only points on
 * screen horizontally count.
 */
function excess(pts: Vec3[], c: CameraState, aspect: number, line: LowerLine): number {
  const m = multiply(perspective(2 * Math.atan(1 / c.focal), aspect, 0.5, 5000), viewOf(c));
  let worst = -Infinity;
  for (const [x, y, z] of pts) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0.5) continue;
    const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    if (nx < -1 || nx > 1) continue;
    const ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    const lineY = line.right + ((line.left - line.right) * (1 - nx)) / 2;
    if (ny - lineY > worst) worst = ny - lineY;
  }
  return worst;
}

/**
 * The lowered camera: rolled so the land's top edge runs along the line (higher on the left),
 * then pitched up just until no part of the land pokes above it.
 */
export function solveLowered(pts: Vec3[], c: CameraState, aspect: number, line: LowerLine, yaw = 0): { theta: number; roll: number } {
  // The line's on-screen angle (NDC y spans 2 units of height, x spans 2 units of width).
  const roll = Math.atan(((line.left - line.right) / 2 / aspect));
  if (excess(pts, pitched(c, 0, yaw, roll), aspect, line) <= 0) return { theta: 0, roll };
  let lo = 0;
  let hi = 1.3;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (excess(pts, pitched(c, mid, yaw, roll), aspect, line) > 0) lo = mid;
    else hi = mid;
  }
  return { theta: hi, roll };
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
