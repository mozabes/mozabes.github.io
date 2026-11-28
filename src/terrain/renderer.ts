import shaderBody from './terrain.wgsl?raw';
import { lookAt, multiply, perspective } from './camera';
import { EXTENT, GRID, HEIGHTMAP_SIZE, type CameraState, type Shape } from './shape';

/** Device pixels to render, capped; 4× MSAA on top keeps edges clean. */
const MAX_DPR = 2;
const SAMPLES = 4;

// The shader's mesh and height-map constants come from shape.ts so there's one source of truth.
const shaderSource = `
const X_MIN: f32 = ${EXTENT.xMin.toFixed(1)};
const X_MAX: f32 = ${EXTENT.xMax.toFixed(1)};
const Z_MIN: f32 = ${EXTENT.zMin.toFixed(1)};
const Z_MAX: f32 = ${EXTENT.zMax.toFixed(1)};
const GRID_X: u32 = ${GRID.x}u;
const GRID_Z: u32 = ${GRID.z}u;
const HEIGHTMAP_SIZE: u32 = ${HEIGHTMAP_SIZE}u;
${shaderBody}`;

export interface RendererOptions {
  /** Seconds to fade in from black. */
  fadeIn?: number;
  /** Animate the waves. */
  animate?: boolean;
}

/**
 * Draws the terrain into a canvas: a sky pass, then the displaced contour mesh, 4× MSAA.
 * Create with TerrainRenderer.create(); returns null where WebGPU isn't available.
 */
export class TerrainRenderer {
  camera: CameraState;
  shape: Shape;
  /** Pointer dent in NDC, eased by the caller. */
  pointer = { x: 0, y: -2, press: 0 };
  /** Editor brush ring (world x, z, radius); hidden when null. */
  brush: { x: number; z: number; radius: number } | null = null;
  animate: boolean;

  private uniforms = new Float32Array(52);
  private color: GPUTexture | null = null;
  private depth: GPUTexture | null = null;
  private frame = 0;
  private start = performance.now();
  private observer: ResizeObserver;
  private onVisibility: () => void;

  private constructor(
    private canvas: HTMLCanvasElement,
    private device: GPUDevice,
    private context: GPUCanvasContext,
    private format: GPUTextureFormat,
    private sky: GPURenderPipeline,
    private mesh: GPURenderPipeline,
    private buffer: GPUBuffer,
    private heightmap: GPUTexture,
    private skyBind: GPUBindGroup,
    private meshBind: GPUBindGroup,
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
    { fadeIn = 1.2, animate = true }: RendererOptions = {},
  ): Promise<TerrainRenderer | null> {
    const fail = (why: string) => {
      console.warn(`Terrain: WebGPU unavailable (${why}); showing the static fallback.`);
      return null;
    };
    if (!navigator.gpu) return fail('navigator.gpu is missing — not supported or disabled by a flag');
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return fail('no adapter — GPU blocklisted or WebGPU disabled');
    const device = await adapter.requestDevice();
    const context = canvas.getContext('webgpu');
    if (!context) return fail('no webgpu canvas context');

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'opaque' });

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

    const buffer = device.createBuffer({ size: 52 * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const texture = device.createTexture({
      size: [HEIGHTMAP_SIZE, HEIGHTMAP_SIZE],
      format: 'r32float',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const skyBind = device.createBindGroup({ layout: sky.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });
    const meshBind = device.createBindGroup({
      layout: mesh.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: texture.createView() },
      ],
    });

    const r = new TerrainRenderer(canvas, device, context, format, sky, mesh, buffer, texture, skyBind, meshBind, camera, shape, fadeIn, animate);
    r.setHeightmap(heightmap);
    return r;
  }

  setHeightmap(map: Float32Array<ArrayBuffer>) {
    this.device.queue.writeTexture({ texture: this.heightmap }, map, { bytesPerRow: HEIGHTMAP_SIZE * 4 }, [HEIGHTMAP_SIZE, HEIGHTMAP_SIZE]);
  }

  /** Seconds of animation time (frozen at 0 when not animating). */
  get time() {
    return this.animate ? (performance.now() - this.start) / 1000 : 0;
  }

  /** World-space ray through a point in NDC, for picking. */
  ray(ndcX: number, ndcY: number): { origin: [number, number, number]; dir: [number, number, number] } {
    const { eye, target, focal } = this.camera;
    const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    const right = norm(cross([0, 1, 0], f));
    const up = cross(f, right);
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
    this.color?.destroy();
    this.depth?.destroy();
    this.heightmap.destroy();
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
  }

  private render = (now: number) => {
    this.frame = requestAnimationFrame(this.render);
    if (!this.color || !this.depth) return;
    const elapsed = (now - this.start) / 1000;
    const { canvas, uniforms: u, camera, shape: s, pointer, brush } = this;
    const aspect = canvas.width / canvas.height;
    u.set(multiply(perspective(2 * Math.atan(1 / camera.focal), aspect, 0.1, 300), lookAtFrom(camera)), 0);
    u.set([...camera.eye, 1], 16);
    u.set([canvas.width, canvas.height, this.time, Math.min(1, elapsed / this.fadeIn)], 20);
    u.set([pointer.x, pointer.y, pointer.press, aspect], 24);
    u.set([s.hillX, s.hillZ, s.hillAmp, s.hillRx], 28);
    u.set([s.hillRz, s.hillRound, s.folds, s.foldCount], 32);
    u.set([s.roll, s.dome, s.climb, s.band], 36);
    u.set([s.tiltZ, s.bendX, s.bendXCenter, s.bendZ], 40);
    u.set([s.bendZCenter, s.colorCycle, s.colorOffset, 0], 44);
    u.set(brush ? [brush.x, brush.z, brush.radius, 1] : [0, 0, 0, 0], 48);
    this.device.queue.writeBuffer(this.buffer, 0, u);

    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.color.createView(),
          resolveTarget: this.context.getCurrentTexture().createView(),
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
    pass.draw(GRID.x * GRID.z * 6);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  };
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lookAtFrom = (c: CameraState) => lookAt(c.eye, c.target);
