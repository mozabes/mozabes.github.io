import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './Intro.css';

interface IntroProps {
  /** Called once the zoom has fully revealed the page (or the intro was skipped). */
  onDone: () => void;
}

/** Timing, in ms. Tuned by eye; tweak freely. */
const T = {
  wordIn: 420,
  // Hi! · (beat) · I'm · Mike · O · 'Brien — a beat after "Hi!", then quick little steps.
  stagger: [0, 650, 800, 950, 1100],
  hold: 550,
  zoom: 1300,
};

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN = 'cubic-bezier(0.7, 0, 0.84, 0)';

/** Keyframes every word enters with. */
const ENTER: Keyframe[] = [
  { opacity: 0, transform: 'translateY(0.12em) scale(0.86)' },
  { opacity: 1, transform: 'translateY(0) scale(1)' },
];

interface Layout {
  w: number;
  h: number;
  size: number;
  left: number;
  lines: [number, number, number];
  mikeX: number;
  oCx: number;
  oCy: number;
  oRx: number;
  oRy: number;
  brienX: number;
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
  const textZoom = useRef<SVGGElement>(null);
  const maskZoom = useRef<SVGGElement>(null);
  const words = useRef<(SVGElement | null)[]>([]);
  const hole = useRef<SVGEllipseElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const finished = useRef(false);

  // Lay the words out from real glyph metrics once fonts are ready.
  useLayoutEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      const g = measure.current;
      if (!g || cancelled) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const size = Math.min(w * 0.09, h * 0.13);
      const texts = Array.from(g.querySelectorAll('text'));
      texts.forEach((t) => t.setAttribute('font-size', String(size)));
      const [hi, im, mike, o, brien] = texts.map((t) => t.getBBox().width);
      const space = size * 0.24;

      // getBBox() on text is the font's line box, not the ink, so size the O from the font: a bold
      // sans O is ~0.74em tall (cap height plus overshoot) with ~0.03em side bearing each side.
      const oRy = size * 0.37;
      const oRx = (o - size * 0.06) / 2;

      const widths = [hi, im + space + mike, o + brien];
      const left = (w - Math.max(...widths)) / 2;
      const lineGap = size * 0.98;
      const lines: [number, number, number] = [h / 2 - lineGap * 0.62, h / 2 + lineGap * 0.38, h / 2 + lineGap * 1.38];

      setLayout({
        w,
        h,
        size,
        left,
        lines,
        mikeX: left + im + space,
        oCx: left + size * 0.03 + oRx,
        oCy: lines[2] - oRy,
        oRx,
        oRy,
        brienX: left + o,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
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

    // Words in, one at a time. The O's window enters with its word.
    words.current.forEach((el, i) => {
      if (el) anims.push(el.animate(ENTER, { duration: T.wordIn, delay: T.stagger[i], easing: EASE_OUT, fill: 'both' }));
    });
    if (hole.current) {
      anims.push(hole.current.animate(ENTER, { duration: T.wordIn, delay: T.stagger[3], easing: EASE_OUT, fill: 'both' }));
    }

    // Then fly through the O: scale both the white type and the mask around the O's centre until
    // the window covers the screen. The white type fades as it rushes past.
    const zoomAt = T.stagger[T.stagger.length - 1] + T.wordIn + T.hold;
    const scale = Math.ceil((Math.hypot(layout.w, layout.h) / Math.min(layout.oRx, layout.oRy)) * 1.1);
    const zoomFrames = [{ transform: 'scale(1)' }, { transform: `scale(${scale})` }];
    const zoomTiming: KeyframeAnimationOptions = { duration: T.zoom, delay: zoomAt, easing: EASE_IN, fill: 'forwards' };
    const z1 = maskZoom.current?.animate(zoomFrames, zoomTiming);
    const z2 = textZoom.current?.animate(
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: `scale(${scale * 0.06})`, opacity: 0, offset: 0.45 },
        { transform: `scale(${scale})`, opacity: 0 },
      ],
      zoomTiming,
    );
    for (const z of [z1, z2]) if (z) anims.push(z);
    if (z1) z1.onfinish = finish;

    const skip = () => anims.forEach((a) => a.finish());
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
      anims.forEach((a) => a.cancel());
    };
  }, [layout, onDone]);

  const set = (i: number) => (el: SVGElement | null) => {
    words.current[i] = el;
  };

  const origin = layout ? { transformOrigin: `${layout.oCx}px ${layout.oCy}px` } : undefined;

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
      {layout && (
        <>
          <defs>
            <mask id="intro-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={layout.w} height={layout.h}>
              <rect width={layout.w} height={layout.h} fill="white" />
              <g ref={maskZoom} className="intro-zoom" style={origin}>
                <ellipse ref={hole} className="intro-word" cx={layout.oCx} cy={layout.oCy} rx={layout.oRx} ry={layout.oRy} fill="black" />
              </g>
            </mask>
            <linearGradient id="intro-o-stroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3a8fff" />
              <stop offset="0.25" stopColor="#9e5cff" />
              <stop offset="0.5" stopColor="#ff57b3" />
              <stop offset="0.75" stopColor="#ffd651" />
              <stop offset="1" stopColor="#6bff8c" />
            </linearGradient>
          </defs>

          <rect width={layout.w} height={layout.h} className="intro-veil" mask="url(#intro-mask)" />

          <g ref={textZoom} className="intro-zoom intro-type" style={origin} fontSize={layout.size}>
            <text ref={set(0)} className="intro-word" x={layout.left} y={layout.lines[0]}>
              Hi!
            </text>
            <text ref={set(1)} className="intro-word" x={layout.left} y={layout.lines[1]}>
              I’m
            </text>
            <text ref={set(2)} className="intro-word" x={layout.mikeX} y={layout.lines[1]}>
              Mike
            </text>
            {/* A hairline of the palette around the O's window; the window itself is in the mask. */}
            <ellipse ref={set(3)} className="intro-word intro-o-ring" cx={layout.oCx} cy={layout.oCy} rx={layout.oRx} ry={layout.oRy} />
            <text ref={set(4)} className="intro-word" x={layout.brienX} y={layout.lines[2]}>
              ’Brien
            </text>
          </g>
        </>
      )}
    </svg>
  );
}
