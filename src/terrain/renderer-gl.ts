import shaderBody from './terrain.glsl?raw';
import { multiply, perspective, viewOf } from './camera';
import { GRID, HEIGHTMAP_SIZE, packShape, type CameraState, type Shape } from './shape';
import { BAKE, needsBake, type Renderer, type RendererOptions } from './renderer';

/** Device pixels to render, capped; the context's MSAA keeps edges clean. */
const MAX_DPR = 2;
/**
 * The lite profile (phones): a quarter of the mesh, no MSAA. It starts at the screen's own
 * resolution, since anything less is stretched and looks fuzzy, and steps down `dpr` if slow.
 */
const LITE = { grid: { x: 320, y: 320 }, dpr: [3, 2, 1.5], bake: { x: 512, y: 256 } };
/**
 * Frames per speed check, the frame time (ms) that counts as slow, frames to skip after
 * a change, and frames to skip at load, so the intro's own work isn't blamed on the terrain.
 */
const PACE = { frames: 60, slow: 21, settle: 30, warmup: 240 };

type Grid = { x: number; y: number };

type Pass = 'SKY' | 'BAKE' | 'MESH';
/** Mesh and bake sizes, and whether the bake is on (it needs a float render target). */
interface Config {
  grid: Grid;
  bake: Grid;
  baked: boolean;
}

const source = (stage: 'VS' | 'FS', pass: Pass, c: Config) => `#version 300 es
#define ${stage}
#define ${pass}
${c.baked ? '#define BAKED' : ''}
const uint GRID_X = ${c.grid.x}u;
const uint GRID_Y = ${c.grid.y}u;
const uint BAKE_X = ${c.bake.x}u;
const uint BAKE_Y = ${c.bake.y}u;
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
  private maxDpr: number;
  /** Lite only: running frame-time check; `before` is the pace and resolution of the last step down. */
  private pace = { last: 0, count: -PACE.warmup, sum: 0, before: null as { ms: number; dpr: number } | null, done: false };
  private baked = { time: NaN, shape: new Float32Array(28) };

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
    private grid: Grid,
    private lite: boolean,
    /** The bake pass, its R32F target and framebuffer; null where float targets aren't renderable. */
    private bake: { program: WebGLProgram; texture: WebGLTexture; fbo: WebGLFramebuffer; size: Grid } | null,
    private onLost?: () => void,
  ) {
    this.camera = camera;
    this.shape = shape;
    this.animate = animate;
    // Every vertex comes from gl_VertexID, but WebGL2 still wants a VAO bound to draw.
    this.vao = gl.createVertexArray()!;
    this.maxDpr = lite ? Math.min(window.devicePixelRatio || 1, LITE.dpr[0]) : MAX_DPR;
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.onVisibility = () => {
      cancelAnimationFrame(this.frame);
      if (!document.hidden) this.frame = requestAnimationFrame(this.render);
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.frame = requestAnimationFrame(this.render);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frame);
    this.onLost?.();
  };

  static create(
    canvas: HTMLCanvasElement,
    camera: CameraState,
    shape: Shape,
    heightmap: Float32Array<ArrayBuffer>,
    { fadeIn = 1.2, animate = true, offscreen = false, lite = false, onLost }: RendererOptions = {},
  ): GLTerrainRenderer | null {
    const gl = canvas.getContext('webgl2', {
      antialias: !lite,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: offscreen,
      powerPreference: lite ? 'default' : 'high-performance',
    });
    if (!gl) {
      console.warn('Terrain: WebGL2 unavailable too; showing the static fallback.');
      return null;
    }
    // The bake renders into R32F, which WebGL2 can only draw to with EXT_color_buffer_float (nearly
    // universal, phones included). Without it, the mesh evaluates the land directly, as before.
    const size = lite ? LITE.bake : BAKE;
    const bakeTex = gl.getExtension('EXT_color_buffer_float') ? makeBakeTarget(gl, size) : null;
    const c: Config = { grid: lite ? LITE.grid : GRID, bake: size, baked: !!bakeTex };
    const sky = link(gl, 'SKY', c);
    const mesh = link(gl, 'MESH', c);
    const bakeProgram = bakeTex ? link(gl, 'BAKE', c) : null;
    if (!sky || !mesh || (bakeTex && !bakeProgram)) return null;
    const bake = bakeTex && bakeProgram ? { program: bakeProgram, ...bakeTex, size } : null;

    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, 60 * 4, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
    for (const p of [sky, mesh, bake?.program]) {
      if (!p) continue;
      gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'Uniforms'), 0);
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p, 'heightmap'), 0);
      gl.uniform1i(gl.getUniformLocation(p, 'baked'), 1);
    }

    // R32F isn't filterable in core WebGL2, but texelFetch doesn't filter; NEAREST keeps it complete.
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, HEIGHTMAP_SIZE, HEIGHTMAP_SIZE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);

    const r = new GLTerrainRenderer(canvas, gl, sky, mesh, buffer, texture, camera, shape, fadeIn, animate, c.grid, lite, bake, onLost);
    r.setHeightmap(heightmap);
    return r;
  }

  setHeightmap(map: Float32Array<ArrayBuffer>) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightmap);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HEIGHTMAP_SIZE, HEIGHTMAP_SIZE, gl.RED, gl.FLOAT, map);
    this.baked.time = NaN;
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
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    const { gl } = this;
    gl.deleteProgram(this.sky);
    gl.deleteProgram(this.mesh);
    gl.deleteBuffer(this.buffer);
    gl.deleteTexture(this.heightmap);
    gl.deleteVertexArray(this.vao);
    if (this.bake) {
      gl.deleteProgram(this.bake.program);
      gl.deleteTexture(this.bake.texture);
      gl.deleteFramebuffer(this.bake.fbo);
    }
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
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
  }

  private render = (now: number) => {
    this.frame = requestAnimationFrame(this.render);
    if (this.lite && !this.pace.done) this.checkPace(now);
    this.draw(now);
  };

  /**
   * Drop the resolution a step while frames are slow. If a step doesn't help, pixels aren't the
   * problem (iOS Low Power Mode caps every page at 30 fps, say), so put the sharpness back and stop.
   */
  private checkPace(now: number) {
    const p = this.pace;
    const ms = now - p.last;
    p.last = now;
    if (ms > 250) return; // first frame, or back from a hidden tab
    if (++p.count <= 0) return;
    p.sum += ms;
    if (p.count < PACE.frames) return;
    const avg = p.sum / p.count;
    p.count = -PACE.settle;
    p.sum = 0;
    if (p.before && avg > p.before.ms * 0.85) {
      this.maxDpr = p.before.dpr;
      p.done = true;
      this.resize();
      return;
    }
    const next = LITE.dpr.find((d) => d < this.maxDpr);
    if (avg <= PACE.slow || next === undefined) {
      p.done = true;
      return;
    }
    p.before = { ms: avg, dpr: this.maxDpr };
    this.maxDpr = next;
    this.resize();
  }

  private draw(now: number) {
    const { gl, canvas, uniforms: u, camera, shape: s, pointer, brush } = this;
    const elapsed = (now - this.start) / 1000;
    const aspect = canvas.width / canvas.height;
    u.set(multiply(perspective(2 * Math.atan(1 / camera.focal), aspect, 0.5, 5000), viewOf(camera)), 0);
    // Phones: line widths and glow are in pixels of a 2x screen, whatever this one is.
    const lineScale = this.lite ? Math.min(window.devicePixelRatio || 1, this.maxDpr) / 2 : 1;
    u.set([...camera.eye, lineScale], 16);
    u.set([canvas.width, canvas.height, this.time, Math.min(1, elapsed / this.fadeIn)], 20);
    u.set([pointer.x, pointer.y, pointer.press, aspect], 24);
    u.set(packShape(s), 28);
    u.set(brush ? [brush.x, brush.y, brush.radius, 1] : [0, 0, 0, 0], 56);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightmap);

    const { bake } = this;
    if (bake && needsBake(this.baked, u)) {
      // Unbind the target from unit 1 while drawing into it (a feedback loop otherwise).
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bake.fbo);
      gl.viewport(0, 0, bake.size.x, bake.size.y);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(bake.program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    if (bake) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bake.texture);
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky: no depth test or write (WebGPU's depthCompare 'always', depthWriteEnabled false).
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.sky);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.useProgram(this.mesh);
    gl.drawArrays(gl.TRIANGLES, 0, this.grid.x * this.grid.y * 6);
  }
}

/** The R32F bake texture and a framebuffer onto it, or null if the driver won't draw to it. */
function makeBakeTarget(gl: WebGL2RenderingContext, size: Grid) {
  const texture = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, size.x, size.y);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
  if (ok) return { texture, fbo };
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(texture);
  return null;
}

function link(gl: WebGL2RenderingContext, pass: Pass, c: Config): WebGLProgram | null {
  const compile = (type: number, stage: 'VS' | 'FS') => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, source(stage, pass, c));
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
