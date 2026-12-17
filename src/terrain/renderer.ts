import shaderBody from './terrain.wgsl?raw';
import { multiply, perspective, viewOf } from './camera';
import { GRID, HEIGHTMAP_SIZE, packShape, type CameraState, type Shape } from './shape';
import { GLTerrainRenderer } from './renderer-gl';

/** Device pixels to render, capped; 4× MSAA on top keeps edges clean. */
const MAX_DPR = 2;
const SAMPLES = 4;
/**
 * Texels of the per-frame height bake: nodes span the plane edge to edge, so with the default
 * 1350 x 650 land that's about 1.3 units a texel, against undulations no finer than ~18 units.
 */
export const BAKE = { x: 1024, y: 512 };

// The shader's mesh and height-map constants come from shape.ts so there's one source of truth.
const shaderSource = `
const GRID_X: u32 = ${GRID.x}u;
const GRID_Y: u32 = ${GRID.y}u;
const BAKE_X: u32 = ${BAKE.x}u;
const BAKE_Y: u32 = ${BAKE.y}u;
const HEIGHTMAP_SIZE: u32 = ${HEIGHTMAP_SIZE}u;
${shaderBody}`;

export interface RendererOptions {
  /** Seconds to fade in from black. */
  fadeIn?: number;
  /** Animate the waves. */
  animate?: boolean;
  /**
   * Render into an off-screen texture instead of the canvas's WebGPU context (read it back with
   * capture()). Dev-only: headless Chromium can't present a WebGPU canvas but can render off-screen.
   */
  offscreen?: boolean;
  /**
   * Which GPU API to draw with. 'auto' (the default) uses WebGPU and falls back to WebGL2. Add
   * ?renderer=webgl (or webgpu) to the page URL to force one.
   */
  backend?: 'auto' | 'webgpu' | 'webgl';
  /**
   * Phones: a coarser mesh, no MSAA, and native resolution that steps down if the frame rate
   * suffers (WebGL2 only). Contours stay sharp because the fragment shader evaluates height per pixel.
   */
  lite?: boolean;
  /** Called if the GPU context is lost (phones do this under memory pressure). */
  onLost?: () => void;
}

/** What both renderers (WebGPU here, WebGL2 in renderer-gl.ts) offer their callers. */
export interface Renderer {
  readonly backend: 'webgpu' | 'webgl';
  camera: CameraState;
  shape: Shape;
  /** Pointer dent in NDC, eased by the caller. */
  pointer: { x: number; y: number; press: number };
  /** Editor brush ring (world x, y, radius); hidden when null. */
  brush: { x: number; y: number; radius: number } | null;
  animate: boolean;
  readonly time: number;
  setHeightmap(map: Float32Array<ArrayBuffer>): void;
  ray(ndcX: number, ndcY: number): { origin: [number, number, number]; dir: [number, number, number] };
  capture(): Promise<ImageData>;
  destroy(): void;
}

/**
 * Which renderer last configured each canvas's WebGPU context. In dev, React mounts twice and both
 * renderers set up on the same canvas concurrently; if the discarded one configures last, the
 * context points at its device, which destroy() then kills, and the survivor draws into nothing.
 * So a renderer reclaims the context before drawing whenever it isn't the current owner.
 */
const owners = new WeakMap<HTMLCanvasElement, TerrainRenderer>();

const urlBackend = (): RendererOptions['backend'] => {
  const v = new URLSearchParams(location.search).get('renderer');
  return v === 'webgl' || v === 'webgpu' ? v : undefined;
};

/**
 * Draws the terrain into a canvas: a sky pass, then the displaced contour mesh, 4× MSAA.
 * Create with TerrainRenderer.create(): WebGPU where available, else the WebGL2 twin
 * (renderer-gl.ts), else null.
 */
export class TerrainRenderer implements Renderer {
  readonly backend = 'webgpu' as const;
  camera: CameraState;
  shape: Shape;
  /** Pointer dent in NDC, eased by the caller. */
  pointer = { x: 0, y: -2, press: 0 };
  /** Editor brush ring (world x, y, radius); hidden when null. */
  brush: { x: number; y: number; radius: number } | null = null;
  animate: boolean;

  private uniforms = new Float32Array(60);
  private color: GPUTexture | null = null;
  private depth: GPUTexture | null = null;
  private target: GPUTexture | null = null;
  private frame = 0;
  private start = performance.now();
  private observer: ResizeObserver;
  private onVisibility: () => void;
  /** What the bake last saw; it re-runs only when time, shape or the height map changes. */
  private baked = { time: NaN, shape: new Float32Array(28) };

  private constructor(
    private canvas: HTMLCanvasElement,
    private device: GPUDevice,
    private context: GPUCanvasContext | null,
    private format: GPUTextureFormat,
    private sky: GPURenderPipeline,
    private mesh: GPURenderPipeline,
    private buffer: GPUBuffer,
    private heightmap: GPUTexture,
    private skyBind: GPUBindGroup,
    private meshBind: GPUBindGroup,
    private bake: GPURenderPipeline,
    private bakeTarget: GPUTexture,
    private bakeBind: GPUBindGroup,
    camera: CameraState,
    shape: Shape,
    private fadeIn: number,
    animate: boolean,
  ) {
    this.camera = camera;
    this.shape = shape;
    this.animate = animate;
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

  static async create(
    canvas: HTMLCanvasElement,
    camera: CameraState,
    shape: Shape,
    heightmap: Float32Array<ArrayBuffer>,
    options: RendererOptions = {},
  ): Promise<Renderer | null> {
    const backend = urlBackend() ?? options.backend ?? 'auto';
    if (backend === 'webgl') return GLTerrainRenderer.create(canvas, camera, shape, heightmap, options);
    const gpu = await TerrainRenderer.createWebGPU(canvas, camera, shape, heightmap, options).catch((e) => {
      console.warn('Terrain: WebGPU setup failed.', e);
      return null;
    });
    if (gpu || backend === 'webgpu') return gpu;
    return GLTerrainRenderer.create(canvas, camera, shape, heightmap, options);
  }

  private static async createWebGPU(
    canvas: HTMLCanvasElement,
    camera: CameraState,
    shape: Shape,
    heightmap: Float32Array<ArrayBuffer>,
    { fadeIn = 1.2, animate = true, offscreen = false }: RendererOptions = {},
  ): Promise<TerrainRenderer | null> {
    const fail = (why: string) => {
      console.warn(`Terrain: WebGPU unavailable (${why}); trying WebGL2.`);
      return null;
    };
    if (!navigator.gpu) return fail('navigator.gpu is missing — not supported or disabled by a flag');
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return fail('no adapter — GPU blocklisted or WebGPU disabled');
    const device = await adapter.requestDevice();
    const context = offscreen ? null : canvas.getContext('webgpu');
    if (!offscreen && !context) return fail('no webgpu canvas context');

    const format: GPUTextureFormat = offscreen ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat();
    context?.configure({ device, format, alphaMode: 'opaque' });

    device.addEventListener('uncapturederror', (e) => console.error('WebGPU:', (e as GPUUncapturedErrorEvent).error.message));
    const module = device.createShaderModule({ code: shaderSource });
    module.getCompilationInfo().then((info) => {
      for (const m of info.messages) console[m.type === 'error' ? 'error' : 'warn'](`terrain.wgsl ${m.lineNum}:${m.linePos} ${m.message}`);
    });

    const depthFormat: GPUTextureFormat = 'depth24plus';
    const multisample = { count: SAMPLES };
    const sky = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vsSky' },
      fragment: { module, entryPoint: 'fsSky', targets: [{ format }] },
      depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'always' },
      multisample,
    });
    const mesh = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vsMesh' },
      fragment: { module, entryPoint: 'fsMesh', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'less' },
      multisample,
    });

    const bake = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vsBake' },
      fragment: { module, entryPoint: 'fsBake', targets: [{ format: 'r32float' }] },
    });

    const buffer = device.createBuffer({ size: 60 * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const texture = device.createTexture({
      size: [HEIGHTMAP_SIZE, HEIGHTMAP_SIZE],
      format: 'r32float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const bakeTarget = device.createTexture({
      size: [BAKE.x, BAKE.y],
      format: 'r32float',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const bakeBind = device.createBindGroup({
      layout: bake.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: texture.createView() },
      ],
    });
    const skyBind = device.createBindGroup({ layout: sky.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });
    const meshBind = device.createBindGroup({
      layout: mesh.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 2, resource: bakeTarget.createView() },
      ],
    });

    const r = new TerrainRenderer(canvas, device, context, format, sky, mesh, buffer, texture, skyBind, meshBind, bake, bakeTarget, bakeBind, camera, shape, fadeIn, animate);
    // configure() above just bound the canvas to this device, so this renderer is now its owner.
    // If it turns out to be a discarded mount, destroy() clears that and the survivor reclaims.
    if (context) owners.set(canvas, r);
    r.setHeightmap(heightmap);
    return r;
  }

  setHeightmap(map: Float32Array<ArrayBuffer>) {
    this.device.queue.writeTexture({ texture: this.heightmap }, map, { bytesPerRow: HEIGHTMAP_SIZE * 4 }, [HEIGHTMAP_SIZE, HEIGHTMAP_SIZE]);
    this.baked.time = NaN;
  }

  /** Seconds of animation time (frozen at 0 when not animating). */
  get time() {
    return this.animate ? (performance.now() - this.start) / 1000 : 0;
  }

  /** World-space ray through a point in NDC, for picking. */
  ray(ndcX: number, ndcY: number): { origin: [number, number, number]; dir: [number, number, number] } {
    const { eye, target, focal } = this.camera;
    const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    const right = norm(cross(f, [0, 0, 1]));
    const up = cross(right, f);
    const aspect = this.canvas.width / this.canvas.height;
    const x = ndcX * aspect;
    const d: [number, number, number] = [
      f[0] * focal + right[0] * x + up[0] * ndcY,
      f[1] * focal + right[1] * x + up[1] * ndcY,
      f[2] * focal + right[2] * x + up[2] * ndcY,
    ];
    return { origin: [...eye], dir: norm(d) };
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (owners.get(this.canvas) === this) owners.delete(this.canvas);
    this.color?.destroy();
    this.depth?.destroy();
    this.target?.destroy();
    this.heightmap.destroy();
    this.bakeTarget.destroy();
    this.device.destroy();
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    this.color?.destroy();
    this.depth?.destroy();
    const size = [this.canvas.width, this.canvas.height];
    this.color = this.device.createTexture({ size, format: this.format, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    this.depth = this.device.createTexture({ size, format: 'depth24plus', sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    if (!this.context) {
      this.target?.destroy();
      this.target = this.device.createTexture({ size, format: this.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    }
  }

  /** Read the last off-screen frame back as ImageData (offscreen mode only). */
  async capture(): Promise<ImageData> {
    const tex = this.target;
    if (!tex) throw new Error('capture() needs { offscreen: true }');
    const { width, height } = tex;
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const buf = this.device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = this.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow }, [width, height]);
    this.device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const src = new Uint8Array(buf.getMappedRange());
    const out = new ImageData(width, height);
    for (let y = 0; y < height; y++) out.data.set(src.subarray(y * bytesPerRow, y * bytesPerRow + width * 4), y * width * 4);
    buf.destroy();
    return out;
  }

  private render = (now: number) => {
    this.frame = requestAnimationFrame(this.render);
    if (!this.color || !this.depth) return;
    if (this.context && owners.get(this.canvas) !== this) {
      this.context.configure({ device: this.device, format: this.format, alphaMode: 'opaque' });
      owners.set(this.canvas, this);
    }
    const elapsed = (now - this.start) / 1000;
    const { canvas, uniforms: u, camera, shape: s, pointer, brush } = this;
    const aspect = canvas.width / canvas.height;
    u.set(multiply(perspective(2 * Math.atan(1 / camera.focal), aspect, 0.5, 5000), lookAtFrom(camera)), 0);
    u.set([...camera.eye, 1], 16);
    u.set([canvas.width, canvas.height, this.time, Math.min(1, elapsed / this.fadeIn)], 20);
    u.set([pointer.x, pointer.y, pointer.press, aspect], 24);
    u.set(packShape(s), 28);
    u.set(brush ? [brush.x, brush.y, brush.radius, 1] : [0, 0, 0, 0], 56);
    this.device.queue.writeBuffer(this.buffer, 0, u);

    const encoder = this.device.createCommandEncoder();
    if (needsBake(this.baked, u)) {
      const bake = encoder.beginRenderPass({
        colorAttachments: [{ view: this.bakeTarget.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      bake.setPipeline(this.bake);
      bake.setBindGroup(0, this.bakeBind);
      bake.draw(3);
      bake.end();
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.color.createView(),
          resolveTarget: (this.context ? this.context.getCurrentTexture() : this.target!).createView(),
          loadOp: 'clear',
          storeOp: 'discard',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        },
      ],
      depthStencilAttachment: { view: this.depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
    });
    pass.setPipeline(this.sky);
    pass.setBindGroup(0, this.skyBind);
    pass.draw(3);
    pass.setPipeline(this.mesh);
    pass.setBindGroup(0, this.meshBind);
    pass.draw(GRID.x * GRID.y * 6);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  };
}

/**
 * Whether the height bake is stale: time moved (the land drifts), the shape changed (editor), or
 * the height map was replaced (setHeightmap clears the recorded time). Records the new state when it is.
 */
export function needsBake(last: { time: number; shape: Float32Array }, u: Float32Array): boolean {
  const time = u[22];
  const shape = u.subarray(28, 56);
  if (time === last.time && shape.every((v, i) => v === last.shape[i])) return false;
  last.time = time;
  last.shape.set(shape);
  return true;
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lookAtFrom = (c: CameraState) => viewOf(c);
