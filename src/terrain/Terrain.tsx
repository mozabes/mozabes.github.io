import { useEffect, useRef, useState } from 'react';
import { TerrainRenderer, type Renderer } from './renderer';
import { decodeHeightmap, loadTerrainDoc } from './shape';
import { landPoints, pitched, solveLowered, type LowerLine } from './pitch';

interface TerrainProps {
  /** Seconds to fade the scene in from black. */
  fadeIn?: number;
  className?: string;
  /** Tip the land down so only the bottom ~10% of the screen shows it (the content pages). */
  lowered?: boolean;
}

/**
 * Lowering runs on a spring rather than a fixed tween, so it starts softly, carries a little
 * momentum and settles with a hint of overshoot, and a mid-flight reversal stays smooth.
 * ω sets the speed (about 1.3 s to settle), ζ < 1 lets it overshoot slightly.
 */
const SPRING_W = 5.2;
const SPRING_Z = 0.78;
/** How far the land also turns (radians, clockwise from above) as it tips down. */
const LOWER_YAW = 0.14;
/**
 * Where the land's top edge lands on the pages, in NDC y (-1 is the bottom of the screen, 1 the
 * top) at the left and right edges: the land rolls clockwise so more of it shows on the left.
 */
const LOWER_LINE: LowerLine = { left: -0.4, right: -0.82 };

/**
 * The site's full-screen terrain, as saved from /editor (public/terrain.json). Falls back to a
 * static gradient where neither WebGPU nor WebGL2 is available. The pointer presses a gentle dent into the land.
 * With prefers-reduced-motion the waves hold still.
 */
export function Terrain({ fadeIn = 1.2, className, lowered = false }: TerrainProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);
  const loweredRef = useRef(lowered);
  useEffect(() => {
    loweredRef.current = lowered;
  }, [lowered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let renderer: Renderer | null = null;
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
      const map = decodeHeightmap(doc.heightmap);
      renderer = await TerrainRenderer.create(canvas, doc.camera, doc.shape, map, { fadeIn, animate: !still });
      if (disposed) return renderer?.destroy();
      if (!renderer) return setSupported(false);

      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);
      // Ease the dent after the cursor; snap to the first position rather than sweeping in.
      const p = renderer.pointer;
      const r = renderer;
      // Lowering: tip the camera up until the land's top edge sits near the bottom of the screen.
      // The pitch is re-solved whenever the aspect changes.
      const home = doc.camera;
      const pts = landPoints(doc.shape, map);
      let lift = loweredRef.current ? 1 : 0;
      let vel = 0;
      let theta = 0;
      let roll = 0;
      let solvedAspect = 0;
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
        if (aspect !== solvedAspect) {
          solvedAspect = aspect;
          ({ theta, roll } = solveLowered(pts, home, aspect, LOWER_LINE, LOWER_YAW));
        }
        const goal = loweredRef.current ? 1 : 0;
        if (still) {
          lift = goal;
          vel = 0;
        } else {
          // Semi-implicit Euler in small substeps keeps the spring stable at any frame rate.
          for (let i = 0; i < 4; i++) {
            const h = dt / 4;
            vel += (SPRING_W * SPRING_W * (goal - lift) - 2 * SPRING_Z * SPRING_W * vel) * h;
            lift += vel * h;
          }
        }
        r.camera = pitched(home, theta * lift, LOWER_YAW * lift, roll * lift);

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
      console.warn('Terrain: renderer setup failed; showing the static fallback.', e);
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
