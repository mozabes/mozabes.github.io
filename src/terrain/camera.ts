/** Minimal column-major 4×4 matrix helpers (WGSL's mat4x4f layout). */

export type { Vec3 } from './shape';
import type { Vec3 } from './shape';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Right-handed Z-up look-at: screen-right is forward × up, so +x is on the right looking along +y. */
export function lookAt(eye: Vec3, target: Vec3, up: Vec3 = [0, 0, 1]): Float32Array {
  const f = norm(sub(target, eye));
  const x = norm(cross(f, up));
  const y = cross(x, f);
  const z: Vec3 = [-f[0], -f[1], -f[2]];
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

/** The view matrix for a camera, including its roll (positive turns the picture clockwise). */
export function viewOf(c: { eye: Vec3; target: Vec3; roll?: number }): Float32Array {
  const roll = c.roll ?? 0;
  if (!roll) return lookAt(c.eye, c.target);
  // Tilt the up vector toward screen-left; the world then appears turned clockwise.
  const f = norm(sub(c.target, c.eye));
  const x = norm(cross(f, [0, 0, 1]));
  const y = cross(x, f);
  const cs = Math.cos(roll);
  const sn = Math.sin(roll);
  return lookAt(c.eye, c.target, [y[0] * cs - x[0] * sn, y[1] * cs - x[1] * sn, y[2] * cs - x[2] * sn]);
}

/** Perspective with WebGPU's 0..1 depth range. */
export function perspective(fovY: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far * nf, -1, 0, 0, far * near * nf, 0]);
}

export function multiply(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}
