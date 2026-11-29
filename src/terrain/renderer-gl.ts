import shaderBody from './terrain.glsl?raw';
import { lookAt, multiply, perspective } from './camera';
import { GRID, HEIGHTMAP_SIZE, packShape, type CameraState, type Shape } from './shape';
import type { Renderer, RendererOptions } from './renderer';

/** Device pixels to render, capped; the context's MSAA keeps edges clean. */
const MAX_DPR = 2;

const source = (stage: 'VS' | 'FS', pass: 'SKY' | 'MESH') => `#version 300 es
#define ${stage}
#define ${pass}
const uint GRID_X = ${GRID.x}u;
const uint GRID_Y = ${GRID.y}u;
const uint HEIGHTMAP_SIZE = ${HEIGHTMAP_SIZE}u;
${shaderBody}`;

/**
 * The WebGL2 twin of TerrainRenderer (renderer.ts): the same passes, uniforms and picture from
 * terrain.glsl, for browsers without WebGPU. Same public surface, so callers don't care which.
 */
export class GLTerrainRenderer implements Renderer {
  readonly backend = 'webgl' as const;
  camera: CameraState;
  shape: Shape;
  pointer = { x: 0, y: -2, press: 0 };
  brush: { x: number; y: number; radius: number } | null = null;
  animate: boolean;

  private uniforms = new Float32Array(60);
  private frame = 0;
  private start = performance.now();
  private observer: ResizeObserver;
  private onVisibility: () => void;
  private vao: WebGLVertexArrayObject;

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    private sky: WebGLProgram,
    private mesh: WebGLProgram,
    private buffer: WebGLBuffer,
    private heightmap: WebGLTexture,
    camera: CameraState,
    shape: Shape,
    private fadeIn: number,
    animate: boolean,
  ) {
    this.camera = camera;
    this.shape = shape;
    this.animate = animate;
    // Every vertex comes from gl_VertexID, but WebGL2 still wants a VAO bound to draw.
    this.vao = gl.createVertexArray()!;
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.onVisibility = () => {
      cancelAnimationFrame(this.frame);
      if (!document.hidden) this.frame = requestAnimationFrame(this.render);
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.frame = requestAnimationFrame(this.render);
  }

  static create(
    canvas: HTMLCanvasElement,
    camera: CameraState,
    shape: Shape,
    heightmap: Float32Array<ArrayBuffer>,
    { fadeIn = 1.2, animate = true, offscreen = false }: RendererOptions = {},
  ): GLTerrainRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: offscreen, powerPreference: 'high-performance' });
    if (!gl) {
      console.warn('Terrain: WebGL2 unavailable too; showing the static fallback.');
      return null;
    }
    const sky = link(gl, 'SKY');
    const mesh = link(gl, 'MESH');
    if (!sky || !mesh) return null;

    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, 60 * 4, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
    for (const p of [sky, mesh]) {
      gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'Uniforms'), 0);
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p, 'heightmap'), 0);
    }

    // R32F isn't filterable in core WebGL2, but texelFetch doesn't filter; NEAREST keeps it complete.
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, HEIGHTMAP_SIZE, HEIGHTMAP_SIZE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);

    const r = new GLTerrainRenderer(canvas, gl, sky, mesh, buffer, texture, camera, shape, fadeIn, animate);
    r.setHeightmap(heightmap);
    return r;
  }

  setHeightmap(map: Float32Array<ArrayBuffer>) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightmap);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HEIGHTMAP_SIZE, HEIGHTMAP_SIZE, gl.RED, gl.FLOAT, map);
  }

  get time() {
    return this.animate ? (performance.now() - this.start) / 1000 : 0;
  }

  ray(ndcX: number, ndcY: number): { origin: [number, number, number]; dir: [number, number, number] } {
    const { eye, target, focal } = this.camera;
    const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    const right = norm(cross(f, [0, 0, 1]));
    const up = cross(right, f);
    const x = ndcX * (this.canvas.width / this.canvas.height);
    const d: V3 = [f[0] * focal + right[0] * x + up[0] * ndcY, f[1] * focal + right[1] * x + up[1] * ndcY, f[2] * focal + right[2] * x + up[2] * ndcY];
    return { origin: [...eye], dir: norm(d) };
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    const { gl } = this;
    gl.deleteProgram(this.sky);
    gl.deleteProgram(this.mesh);
    gl.deleteBuffer(this.buffer);
    gl.deleteTexture(this.heightmap);
    gl.deleteVertexArray(this.vao);
    // Don't loseContext(): a canvas has one WebGL context for life, and React's StrictMode (or any
    // remount) creates the next renderer on this same canvas, which would then get a dead context.
  }

  /** Draw a frame now and read it back (flipped right way up). */
  async capture(): Promise<ImageData> {
    const { gl, canvas } = this;
    this.draw(performance.now());
    const { width, height } = canvas;
    const src = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const out = new ImageData(width, height);
    for (let y = 0; y < height; y++) out.data.set(src.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    return out;
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
  }

  private render = (now: number) => {
    this.frame = requestAnimationFrame(this.render);
    this.draw(now);
  };

  private draw(now: number) {
    const { gl, canvas, uniforms: u, camera, shape: s, pointer, brush } = this;
    const elapsed = (now - this.start) / 1000;
    const aspect = canvas.width / canvas.height;
    u.set(multiply(perspective(2 * Math.atan(1 / camera.focal), aspect, 0.5, 5000), lookAt(camera.eye, camera.target)), 0);
    u.set([...camera.eye, 1], 16);
    u.set([canvas.width, canvas.height, this.time, Math.min(1, elapsed / this.fadeIn)], 20);
    u.set([pointer.x, pointer.y, pointer.press, aspect], 24);
    u.set(packShape(s), 28);
    u.set(brush ? [brush.x, brush.y, brush.radius, 1] : [0, 0, 0, 0], 56);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightmap);

    // Sky: no depth test or write (WebGPU's depthCompare 'always', depthWriteEnabled false).
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.sky);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.useProgram(this.mesh);
    gl.drawArrays(gl.TRIANGLES, 0, GRID.x * GRID.y * 6);
  }
}

function link(gl: WebGL2RenderingContext, pass: 'SKY' | 'MESH'): WebGLProgram | null {
  const compile = (type: number, stage: 'VS' | 'FS') => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, source(stage, pass));
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(`terrain.glsl (${pass} ${stage}):`, gl.getShaderInfoLog(sh));
    return sh;
  };
  const p = gl.createProgram()!;
  const vs = compile(gl.VERTEX_SHADER, 'VS');
  const fs = compile(gl.FRAGMENT_SHADER, 'FS');
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error(`terrain.glsl (${pass}) link:`, gl.getProgramInfoLog(p));
    return null;
  }
  return p;
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
