import { useEffect, useRef, useState } from 'react';
import { TerrainRenderer, type Renderer } from './renderer';
import { decodeHeightmap, loadTerrainDoc } from './shape';
import { landPoints, pitched, solveLowered, type LowerLine } from './pitch';
import { isTouchDevice, markTerrainReady } from './ready';

interface TerrainProps {
  /** Seconds to fade the scene in from black. */
  fadeIn?: number;
  className?: string;
  /** Tip the land down so only the bottom ~10% of the screen shows it (the content pages). */
  lowered?: boolean;
}

/**
 * Lowering is a camera move, so it's built to ease rather than lurch:
 * - The goal itself glides in (a critically damped stage), so the move eases off the mark
 *   instead of starting at full acceleration on the first frame, as a spring on a step does.
 * - Pitch, yaw and roll then follow on springs. They share one setting on purpose: giving yaw
 *   and roll looser springs made them trail the pitch and overshoot, which read as the land
 *   sliding sideways as it dropped. Settles in about 1.3 s; reversing mid-move stays smooth
 *   because every stage keeps its velocity.
 * ω sets each stage's speed, ζ < 1 lets it overshoot.
 */
const GLIDE = { w: 10, z: 1 };
const FOLLOW = { w: 6.0, z: 0.75 };
const AXES = { pitch: FOLLOW, yaw: FOLLOW, roll: FOLLOW };

interface Spring {
  x: number;
  v: number;
}

/** Semi-implicit Euler in small substeps, stable at any frame rate. */
function stepSpring(s: Spring, goal: number, { w, z }: { w: number; z: number }, dt: number) {
  for (let i = 0; i < 4; i++) {
    const h = dt / 4;
    s.v += (w * w * (goal - s.x) - 2 * z * w * s.v) * h;
    s.x += s.v * h;
  }
}
/** How far the land also turns (radians, clockwise from above) as it tips down. */
const LOWER_YAW = 0.14;
/**
 * Where the land's top edge lands on the pages, in NDC y (-1 is the bottom of the screen, 1 the
 * top) at the left and right edges: the land rolls clockwise so more of it shows on the left.
 */
const LOWER_LINE: LowerLine = { left: -0.4, right: -0.82 };
/** Phones: a little lower, to leave more of the small screen to the text. */
const LOWER_LINE_PHONE: LowerLine = { left: -0.52, right: -0.9 };
const PHONE_WIDTH = 640;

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
      // Phones get WebGL2 in its lite profile: the most dependable API there, and light enough
      // to hold frame rate. ?renderer=webgpu still forces WebGPU.
      const touch = isTouchDevice();
      renderer = await TerrainRenderer.create(canvas, doc.camera, doc.shape, map, {
        fadeIn,
        animate: !still,
        backend: touch ? 'webgl' : 'auto',
        lite: touch,
        onLost: () => !disposed && setSupported(false),
      });
      if (disposed) return renderer?.destroy();
      if (!renderer) {
        markTerrainReady();
        return setSupported(false);
      }
      // The renderer draws on its next animation frame; signal after that one has gone out.
      requestAnimationFrame(() => requestAnimationFrame(markTerrainReady));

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
      const start = loweredRef.current ? 1 : 0;
      const glide: Spring = { x: start, v: 0 };
      const axis = { pitch: { x: start, v: 0 }, yaw: { x: start, v: 0 }, roll: { x: start, v: 0 } };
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
          ({ theta, roll } = solveLowered(pts, home, aspect, canvas.clientWidth <= PHONE_WIDTH ? LOWER_LINE_PHONE : LOWER_LINE, LOWER_YAW));
        }
        const goal = loweredRef.current ? 1 : 0;
        if (still) {
          for (const sp of [glide, axis.pitch, axis.yaw, axis.roll]) {
            sp.x = goal;
            sp.v = 0;
          }
        } else {
          stepSpring(glide, goal, GLIDE, dt);
          stepSpring(axis.pitch, glide.x, AXES.pitch, dt);
          stepSpring(axis.yaw, glide.x, AXES.yaw, dt);
          stepSpring(axis.roll, glide.x, AXES.roll, dt);
        }
        r.camera = pitched(home, theta * axis.pitch.x, LOWER_YAW * axis.yaw.x, roll * axis.roll.x);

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
      markTerrainReady();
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
