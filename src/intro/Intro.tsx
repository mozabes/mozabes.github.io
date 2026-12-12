import { useLayoutEffect, useRef, useState } from 'react';
import './Intro.css';
import { isTouchDevice, terrainReady } from '../terrain/ready';

interface IntroProps {
  /** Called once the zoom has fully revealed the page (or the intro was skipped). */
  onDone: () => void;
}

/** Timing, in ms. Tuned by eye; tweak freely. */
const T = {
  // After the terrain's first frame: a breath before "Hi!", so it doesn't land on a page that's
  // still loading. Phones get a longer one; they settle (address bar, shader compile) more slowly.
  start: 350,
  startTouch: 700,
  // Longest to wait for the terrain before starting anyway.
  readyTimeout: 2500,
  wordIn: 950,
  // Hi! · (beat) · I'm · Mike · O · 'Brien — a beat after "Hi!", then quick little steps.
  stagger: [0, 650, 800, 950, 1100],
  hold: 350,
  // Words leave one at a time (Hi!, I'm, Mike, 'Brien), then the O carries us through.
  leave: 650,
  leaveStagger: 80,
  // Fraction of 'Brien's exit to wait before the O sets off.
  oWait: 0.6,
  zoom: 700,
};

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Progress through the O zoom, on a log scale (the scale is `max ** zoomCurve(p)`, so equal steps
 * read as equal forward speed). It eases off slowly, then accelerates hard, ending about 37x
 * faster than it starts: the rush of flying through. (Plain p² started from a standstill and
 * only reached 2x, which felt like a slow push.)
 */
const zoomCurve = (p: number) => 0.1 * p + 0.9 * p ** 4;
const EASE_IN = 'cubic-bezier(0.7, 0, 0.84, 0)';

/** An underdamped spring (about 15% overshoot, settled by the end) as a CSS linear() easing. */
const SPRING = (() => {
  const w = 13;
  const z = 0.52;
  const wd = w * Math.sqrt(1 - z * z);
  const pts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const y = i === 60 ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    pts.push(y.toFixed(4));
  }
  return `linear(${pts.join(', ')})`;
})();

/** Scale by `s` about (cx, cy), optionally shifted down by dy. For elements with origin 0 0. */
const about = (cx: number, cy: number, s: number, dy = 0) => `translate(${cx}px, ${cy + dy}px) scale(${s}) translate(${-cx}px, ${-cy}px)`;

interface Layout {
  w: number;
  h: number;
  size: number;
  left: number;
  lines: [number, number, number];
  mikeX: number;
  brienX: number;
  /** Centre of the O's counter (its hole), where everything flies through. */
  cx: number;
  cy: number;
  /** The window: halfway into the O's stroke, so the white O always covers its edge. */
  rx: number;
  ry: number;
}

/**
 * Find the O's ink from real pixels: draw it on a canvas and scan the middle row and column for
 * the outer and inner (counter) edges. Returns them relative to the pen position on the baseline.
 */
function measureO(font: string, size: number) {
  const k = 4; // supersample
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = font;
  const m = ctx.measureText('O');
  const pad = size * 0.2;
  const W = Math.ceil((m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2) * k);
  const H = Math.ceil((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2) * k);
  ctx.canvas.width = W;
  ctx.canvas.height = H;
  ctx.scale(k, k);
  ctx.font = font;
  ctx.fillStyle = '#fff';
  const penX = pad + m.actualBoundingBoxLeft;
  const baseY = pad + m.actualBoundingBoxAscent;
  ctx.fillText('O', penX, baseY);
  const data = ctx.getImageData(0, 0, W, H).data;
  const ink = (x: number, y: number) => data[(y * W + x) * 4 + 3] > 127;
  // Outer box from the metrics; scan through its middle.
  const outerL = penX - m.actualBoundingBoxLeft;
  const outerR = penX + m.actualBoundingBoxRight;
  const outerT = baseY - m.actualBoundingBoxAscent;
  const outerB = baseY + m.actualBoundingBoxDescent;
  const row = Math.round(((outerT + outerB) / 2) * k);
  const col = Math.round(((outerL + outerR) / 2) * k);
  const scan = (from: number, to: number, at: (i: number) => boolean) => {
    const step = from < to ? 1 : -1;
    let i = from;
    while (i !== to && !at(i)) i += step; // to the outer edge
    while (i !== to && at(i)) i += step; // through the stroke to the counter
    return i / k;
  };
  const innerL = scan(0, W - 1, (x) => ink(x, row));
  const innerR = scan(W - 1, 0, (x) => ink(x, row));
  const innerT = scan(0, H - 1, (y) => ink(col, y));
  const innerB = scan(H - 1, 0, (y) => ink(col, y));
  const cx = (innerL + innerR) / 2 - penX;
  const cy = (innerT + innerB) / 2 - baseY;
  const rx = ((innerR - innerL) / 2 + (outerR - outerL) / 2) / 2;
  const ry = ((innerB - innerT) / 2 + (outerB - outerT) / 2) / 2;
  return { cx, cy, rx, ry };
}

/**
 * Near-black screen with "Hi! / I'm Mike / O'Brien" in white, left-aligned. The O is a solid oval
 * cut out of the dark layer (an SVG mask), the one window onto the live page behind. The words
 * arrive one at a time; then everything rushes toward the camera through the O until the window
 * fills the screen and the layer is gone. Click or press any key to skip.
 */
export function Intro({ onDone }: IntroProps) {
  const svg = useRef<SVGSVGElement>(null);
  const measure = useRef<SVGGElement>(null);
  const words = useRef<(SVGElement | null)[]>([]);
  const flyRefs = useRef<(SVGGElement | null)[]>([]);
  const oEnterRef = useRef<SVGGElement>(null);
  const oFlyRef = useRef<SVGGElement>(null);
  const holeEnterRef = useRef<SVGGElement>(null);
  const holeFlyRef = useRef<SVGGElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const finished = useRef(false);

  // Lay the words out from real glyph metrics once fonts are ready.
  useLayoutEffect(() => {
    let cancelled = false;
    const touch = isTouchDevice();
    const timeout = new Promise<void>((r) => setTimeout(r, T.readyTimeout));
    Promise.all([document.fonts.ready, Promise.race([terrainReady, timeout])])
      .then(() => new Promise((r) => setTimeout(r, touch ? T.startTouch : T.start)))
      .then(() => {
      const g = measure.current;
      if (!g || cancelled) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const size = Math.min(w * 0.09, h * 0.13);
      const texts = Array.from(g.querySelectorAll('text'));
      texts.forEach((t) => t.setAttribute('font-size', String(size)));
      const [hi, im, mike, o, brien] = texts.map((t) => t.getBBox().width);
      const space = size * 0.24;

      const widths = [hi, im + space + mike, o + brien];
      const left = (w - Math.max(...widths)) / 2;
      const lineGap = size * 0.98;
      const lines: [number, number, number] = [h / 2 - lineGap * 0.62, h / 2 + lineGap * 0.38, h / 2 + lineGap * 1.38];
      const cs = getComputedStyle(texts[3]);
      const ring = measureO(`${cs.fontWeight} ${size}px ${cs.fontFamily}`, size);

      setLayout({
        w,
        h,
        size,
        left,
        lines,
        mikeX: left + im + space,
        brienX: left + o,
        cx: left + ring.cx,
        cy: lines[2] + ring.cy,
        rx: ring.rx,
        ry: ring.ry,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // A layout effect, not a plain effect: the words render at rest (fully visible), and their
  // animations start invisible. Starting them before the first paint avoids a one-frame flash
  // of the whole line on load.
  useLayoutEffect(() => {
    if (!layout) return;
    const anims: Animation[] = [];
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onDone();
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const a = svg.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 1200, fill: 'forwards' });
      if (a) a.onfinish = finish;
      return () => a?.cancel();
    }

    const { cx, cy, size } = layout;
    const fade = (el: Element, delay: number) =>
      anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay, easing: EASE_OUT, fill: 'both' }));

    // Words in, one at a time, on a spring. Each word pops up about its own centre.
    words.current.forEach((el, i) => {
      if (!el) return;
      const enter = [{ transform: `translateY(${size * 0.3}px) scale(0.55)` }, { transform: 'translateY(0) scale(1)' }];
      anims.push(el.animate(enter, { duration: T.wordIn, delay: T.stagger[i], easing: SPRING, fill: 'both' }));
      fade(el, T.stagger[i]);
    });
    // The O and its window share one transform about the counter's centre, so they never drift.
    const oEnter = [{ transform: about(cx, cy, 0.55, size * 0.3) }, { transform: about(cx, cy, 1) }];
    for (const el of [oEnterRef.current, holeEnterRef.current]) {
      if (!el) continue;
      anims.push(el.animate(oEnter, { duration: T.wordIn, delay: T.stagger[3], easing: SPRING, fill: 'both' }));
      fade(el, T.stagger[3]);
    }

    // Then leave: Hi!, I'm, Mike, 'Brien rush past the camera one after another, through the O.
    const leaveAt = T.stagger[T.stagger.length - 1] + T.wordIn * 0.7 + T.hold;
    [0, 1, 2, 4].forEach((i, k) => {
      const el = flyRefs.current[i];
      if (!el) return;
      anims.push(
        el.animate(
          [
            { transform: about(cx, cy, 1), opacity: 1 },
            { transform: about(cx, cy, 7), opacity: 0 },
          ],
          { duration: T.leave, delay: leaveAt + k * T.leaveStagger, easing: EASE_IN, fill: 'forwards' },
        ),
      );
    });

    // Last, the O: it and its window grow together until the window covers the screen.
    // It waits until 'Brien (the last word out) is most of the way gone, then rushes.
    const zoomAt = leaveAt + 3 * T.leaveStagger + T.leave * T.oWait;
    const scale = Math.ceil((Math.hypot(layout.w, layout.h) / Math.min(layout.rx, layout.ry)) * 1.15);
    // Driven from one rAF loop that writes both transforms in the same frame: as separate
    // animations the mask and the O could land on different frames, and at this scale a frame's
    // difference shows the hole sliding off the letter. The scale grows geometrically, which reads
    // as flying forward; `zoomCurve` shapes how that speed builds.
    let zoomRaf = 0;
    let zoomStart = 0;
    const setZoom = (p: number) => {
      const t = about(cx, cy, Math.pow(scale, zoomCurve(p)));
      holeFlyRef.current?.style.setProperty('transform', t);
      oFlyRef.current?.style.setProperty('transform', t);
    };
    const zoomTick = (now: number) => {
      if (!zoomStart) zoomStart = now;
      const p = Math.min(1, (now - zoomStart) / T.zoom);
      setZoom(p);
      if (p < 1) zoomRaf = requestAnimationFrame(zoomTick);
      else finish();
    };
    const zoomTimer = window.setTimeout(() => (zoomRaf = requestAnimationFrame(zoomTick)), zoomAt);

    const skip = () => {
      anims.forEach((a) => a.finish());
      clearTimeout(zoomTimer);
      cancelAnimationFrame(zoomRaf);
      setZoom(1);
      finish();
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
      anims.forEach((a) => a.cancel());
      clearTimeout(zoomTimer);
      cancelAnimationFrame(zoomRaf);
    };
  }, [layout, onDone]);

  const set = (i: number) => (el: SVGElement | null) => {
    words.current[i] = el;
  };
  const fly = (i: number) => (el: SVGGElement | null) => {
    flyRefs.current[i] = el;
  };

  return (
    <svg ref={svg} className="intro" width="100%" height="100%" role="img" aria-label="Hi! I'm Mike O'Brien">
      {/* Off-screen copies used only to measure glyph widths. */}
      <g ref={measure} className="intro-measure" aria-hidden="true">
        <text>Hi!</text>
        <text>I’m</text>
        <text>Mike</text>
        <text>O</text>
        <text>’Brien</text>
      </g>
      {/* Until the words are laid out, a plain veil keeps the page covered. */}
      {!layout && <rect width="100%" height="100%" className="intro-veil" />}
      {layout && (
        <>
          <defs>
            <mask id="intro-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={layout.w} height={layout.h}>
              <rect width={layout.w} height={layout.h} fill="white" />
              <g ref={holeFlyRef} className="intro-abs">
                <g ref={holeEnterRef} className="intro-abs">
                  <ellipse cx={layout.cx} cy={layout.cy} rx={layout.rx} ry={layout.ry} fill="black" />
                </g>
              </g>
            </mask>
          </defs>

          <rect width={layout.w} height={layout.h} className="intro-veil" mask="url(#intro-mask)" />

          <g className="intro-type" fontSize={layout.size}>
            <g ref={fly(0)} className="intro-abs">
              <text ref={set(0)} className="intro-word" x={layout.left} y={layout.lines[0]}>
                Hi!
              </text>
            </g>
            <g ref={fly(1)} className="intro-abs">
              <text ref={set(1)} className="intro-word" x={layout.left} y={layout.lines[1]}>
                I’m
              </text>
            </g>
            <g ref={fly(2)} className="intro-abs">
              <text ref={set(2)} className="intro-word" x={layout.mikeX} y={layout.lines[1]}>
                Mike
              </text>
            </g>
            <g ref={fly(4)} className="intro-abs">
              <text ref={set(4)} className="intro-word" x={layout.brienX} y={layout.lines[2]}>
                ’Brien
              </text>
            </g>
            {/* The white O; its counter is the window cut in the mask above. */}
            <g ref={oFlyRef} className="intro-abs">
              <g ref={oEnterRef} className="intro-abs">
                <text x={layout.left} y={layout.lines[2]}>
                  O
                </text>
              </g>
            </g>
          </g>
        </>
      )}
    </svg>
  );
}
