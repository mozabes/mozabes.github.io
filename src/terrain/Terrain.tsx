import { useEffect, useRef, useState } from 'react';
import { TerrainRenderer } from './renderer';
import { decodeHeightmap, loadTerrainDoc } from './shape';

interface TerrainProps {
  /** Seconds to fade the scene in from black. */
  fadeIn?: number;
  className?: string;
}

/**
 * The site's full-screen terrain, as saved from /editor (public/terrain.json). Falls back to a
 * static gradient where WebGPU is unavailable. The pointer presses a gentle dent into the land.
 * With prefers-reduced-motion the waves hold still.
 */
export function Terrain({ fadeIn = 1.2, className }: TerrainProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let renderer: TerrainRenderer | null = null;
    let raf = 0;

    const target = { x: 0, y: -2, press: 0 };
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -((e.clientY / window.innerHeight) * 2 - 1);
      target.press = 1;
    };
    const onLeave = () => {
      target.press = 0;
    };

    (async () => {
      const doc = await loadTerrainDoc();
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer = await TerrainRenderer.create(canvas, doc.camera, doc.shape, decodeHeightmap(doc.heightmap), { fadeIn, animate: !still });
      if (disposed) return renderer?.destroy();
      if (!renderer) return setSupported(false);

      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);
      // Ease the dent after the cursor; snap to the first position rather than sweeping in.
      const p = renderer.pointer;
      const tick = () => {
        if (p.press < 0.01 && target.press > 0) {
          p.x = target.x;
          p.y = target.y;
        }
        p.x += (target.x - p.x) * 0.12;
        p.y += (target.y - p.y) * 0.12;
        p.press += (target.press - p.press) * 0.06;
        raf = requestAnimationFrame(tick);
      };
      tick();
    })().catch((e) => {
      console.warn('Terrain: WebGPU setup failed; showing the static fallback.', e);
      if (!disposed) setSupported(false);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      renderer?.destroy();
    };
  }, [fadeIn]);

  return supported ? (
    <canvas ref={canvasRef} className={className} aria-hidden="true" />
  ) : (
    <div className={`${className ?? ''} terrain-fallback`} aria-hidden="true" />
  );
}
