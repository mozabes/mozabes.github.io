import { useEffect, useRef, useState } from 'react';
import shaderSource from './terrain.wgsl?raw';
import { lookAt, multiply, perspective, type Vec3 } from './camera';

interface TerrainProps {
  /** Seconds to fade the scene in from black. */
  fadeIn?: number;
  className?: string;
}

/** Device pixels to render, capped; 4× MSAA on top keeps edges clean. */
const MAX_DPR = 2;
const SAMPLES = 4;

/** Framing, tuned against the keyframe: above the summit, looking down across the crest. */
const CAMERA: { eye: Vec3; target: Vec3; focal: number } = { eye: [0, 13.5, -2], target: [2, 3.6, 26], focal: 2 };

/**
 * Full-screen WebGPU terrain (a displaced mesh drawn as contour lines). Falls back to a static gradient (the parent's CSS)
 * where WebGPU is unavailable. With prefers-reduced-motion the land holds still (the pointer dent
 * still responds).
 */
export function Terrain({ fadeIn = 1.2, className }: TerrainProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let frame = 0;
    let cleanup = () => {};

    (async () => {
      const fail = (why: string) => {
        console.warn(`Terrain: WebGPU unavailable (${why}); showing the static fallback.`);
        if (!disposed) setSupported(false);
      };
      if (!navigator.gpu) return fail('navigator.gpu is missing — not supported or disabled by a flag');
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return fail('no adapter — GPU blocklisted or WebGPU disabled');
      const device = await adapter.requestDevice();
      const context = canvas.getContext('webgpu');
      if (!context) return fail('no webgpu canvas context');
      if (disposed) return;

      const format = navigator.gpu.getPreferredCanvasFormat();
      context.configure({ device, format, alphaMode: 'opaque' });

      const module = device.createShaderModule({ code: shaderSource });
      device.addEventListener('uncapturederror', (e) => console.error('WebGPU:', (e as GPUUncapturedErrorEvent).error.message));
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
      // Must match GRID_X / GRID_Z in terrain.wgsl.
      const MESH_VERTICES = 420 * 280 * 6;

      // viewProj(16) camPos(4) frame(4) pointer(4) = 28 floats.
      const uniforms = new Float32Array(28);
      const buffer = device.createBuffer({ size: uniforms.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const skyBind = device.createBindGroup({ layout: sky.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });
      const meshBind = device.createBindGroup({ layout: mesh.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });

      let color: GPUTexture | null = null;
      let depth: GPUTexture | null = null;
      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
        color?.destroy();
        depth?.destroy();
        const size = [canvas.width, canvas.height];
        color = device.createTexture({ size, format, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
        depth = device.createTexture({ size, format: depthFormat, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);

      // Pointer dent: follows the cursor with a little lag and eases in/out on enter/leave.
      const target = { x: 0, y: -2, press: 0 };
      const pointer = { x: 0, y: -2, press: 0 };
      const onMove = (e: PointerEvent) => {
        target.x = (e.clientX / window.innerWidth) * 2 - 1;
        target.y = -((e.clientY / window.innerHeight) * 2 - 1);
        target.press = 1;
      };
      const onLeave = () => {
        target.press = 0;
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);

      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = performance.now();

      const render = (now: number) => {
        const elapsed = (now - start) / 1000;
        // Snap to the first position rather than sweeping in from off-screen.
        if (pointer.press < 0.01 && target.press > 0) {
          pointer.x = target.x;
          pointer.y = target.y;
        }
        pointer.x += (target.x - pointer.x) * 0.12;
        pointer.y += (target.y - pointer.y) * 0.12;
        pointer.press += (target.press - pointer.press) * 0.06;
        const aspect = canvas.width / canvas.height;
        const viewProj = multiply(perspective(2 * Math.atan(1 / CAMERA.focal), aspect, 0.1, 200), lookAt(CAMERA.eye, CAMERA.target));
        uniforms.set(viewProj, 0);
        uniforms.set([...CAMERA.eye, 1], 16);
        uniforms.set([canvas.width, canvas.height, still ? 0 : elapsed, Math.min(1, elapsed / fadeIn)], 20);
        uniforms.set([pointer.x, pointer.y, pointer.press, aspect], 24);
        device.queue.writeBuffer(buffer, 0, uniforms);
        if (!color || !depth) return;

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: color.createView(),
              resolveTarget: context.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'discard',
              clearValue: { r: 0, g: 0, b: 0, a: 1 },
            },
          ],
          depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
        });
        pass.setPipeline(sky);
        pass.setBindGroup(0, skyBind);
        pass.draw(3);
        pass.setPipeline(mesh);
        pass.setBindGroup(0, meshBind);
        pass.draw(MESH_VERTICES);
        pass.end();
        device.queue.submit([encoder.finish()]);

        // Reduced motion still follows the pointer dent, it just doesn't animate the land.
        frame = requestAnimationFrame(render);
      };
      frame = requestAnimationFrame(render);

      // Don't burn GPU in a background tab.
      const onVisibility = () => {
        cancelAnimationFrame(frame);
        if (!document.hidden) frame = requestAnimationFrame(render);
      };
      document.addEventListener('visibilitychange', onVisibility);

      cleanup = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        window.removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('blur', onLeave);
        document.removeEventListener('visibilitychange', onVisibility);
        color?.destroy();
        depth?.destroy();
        device.destroy();
      };
      // Unmounted while the device was being created: tear down now.
      if (disposed) cleanup();
    })().catch((e) => {
      console.warn('Terrain: WebGPU setup failed; showing the static fallback.', e);
      if (!disposed) setSupported(false);
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [fadeIn]);

  return supported ? (
    <canvas ref={canvasRef} className={className} aria-hidden="true" />
  ) : (
    <div className={`${className ?? ''} terrain-fallback`} aria-hidden="true" />
  );
}
