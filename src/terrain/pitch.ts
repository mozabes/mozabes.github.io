import { lookAt, multiply, perspective } from './camera';
import { sampleHeightmap, shapeHeight, type CameraState, type Shape, type Vec3 } from './shape';

/**
 * Tip the camera up by `theta` radians about its own right axis. On screen the land swings down
 * (clockwise, seen from the camera's left), leaving the sky above for page text.
 */
export function pitched(c: CameraState, theta: number, yaw = 0): CameraState {
  if (theta === 0 && yaw === 0) return c;
  const d0: Vec3 = [c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]];
  // Turn about world z first (positive = the land swings clockwise as seen from above).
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
  return { ...c, target: [c.eye[0] + f2[0] * dist, c.eye[1] + f2[1] * dist, c.eye[2] + f2[2] * dist] };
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

/** Highest NDC y of any on-screen land point for this camera. */
function landTop(pts: Vec3[], c: CameraState, aspect: number): number {
  const m = multiply(perspective(2 * Math.atan(1 / c.focal), aspect, 0.5, 5000), lookAt(c.eye, c.target));
  let top = -Infinity;
  for (const [x, y, z] of pts) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0.5) continue;
    const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    if (nx < -1 || nx > 1) continue;
    const ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    if (ny > top) top = ny;
  }
  return top;
}

/** The pitch that puts the top of the land at NDC y = `top` (-0.8 ≈ only the bottom 10% shows). */
export function solvePitch(pts: Vec3[], c: CameraState, aspect: number, top = -0.8, yaw = 0): number {
  if (landTop(pts, pitched(c, 0, yaw), aspect) <= top) return 0;
  let lo = 0;
  let hi = 1.3;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (landTop(pts, pitched(c, mid, yaw), aspect) > top) lo = mid;
    else hi = mid;
  }
  return hi;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
