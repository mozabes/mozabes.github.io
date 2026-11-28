import { useEffect, useRef, useState } from 'react';
import shaderSource from './terrain.wgsl?raw';

interface TerrainProps {
  /** Seconds to fade the scene in from black. */
  fadeIn?: number;
  className?: string;
}

/** Fraction of device pixels to render; the scene is soft, so this is cheap and invisible. */
const RESOLUTION_SCALE = 0.85;

/**
 * Full-screen WebGPU raymarched terrain. Falls back to a static gradient (the parent's CSS)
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
      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });

      // resolution(2) time reveal pointer(2) pad(2) = 8 floats.
      const uniforms = new Float32Array(8);
      const buffer = device.createBuffer({ size: uniforms.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer } }],
      });

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * RESOLUTION_SCALE;
        canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);

      // Pointer dent: follows the cursor with a little lag and eases in/out on enter/leave.
      const target = { x: 0, y: -2, press: 0 };
      const pointer = { x: 0, y: -2, press: 0 };
      const onMove = (e: PointerEvent) => {
        const aspect = window.innerWidth / window.innerHeight;
        target.x = ((e.clientX / window.innerWidth) * 2 - 1) * aspect;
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
        uniforms.set([canvas.width, canvas.height, still ? 0 : elapsed, Math.min(1, elapsed / fadeIn), pointer.x, pointer.y, pointer.press, 0]);
        device.queue.writeBuffer(buffer, 0, uniforms);

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(3);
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
