import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { linkTo } from './route';

/**
 * Top-left name. On the home page it reads "Mike O'Brien" in white. On a content page it folds
 * into a monogram: "ike" and "'Brien" fade, the M slides into the O, and the O becomes a disc in
 * the page's colour with the M cut out of it, which then flies to the corner. Switching pages
 * spins the disc about Y and swaps the colour edge-on. Going home plays the fold in reverse.
 *
 * The end states live in CSS (`.landing[data-page]`); the animations here only carry the
 * in-between, so a direct load of any page renders correctly with no motion.
 */

/** Monogram disc size, also the cut-out M's size relative to the disc (SVG units of 100). */
const M_SIZE = 54;
const FOLD_MS = 900;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** CSS cubic-bezier() as a function, for easing a hand-driven animation the same way CSS would. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (target: number) => {
    let t = target;
    for (let i = 0; i < 8; i++) {
      const err = x(t) - target;
      const d = dx(t);
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - err / d));
    }
    return ((ay * t + by) * t + cy) * t;
  };
}

const ease = cubicBezier(0.55, 0, 0.15, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, linear between. */
const ramp = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

interface Glyph {
  /** Ink centre, viewport px. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  fontSize: number;
  /** Ink centre above the baseline, as a fraction of the font size. */
  midAbove: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** The ink box of a single-character inline-block span, in viewport px, from canvas metrics. */
function glyphBox(span: HTMLElement): Glyph {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  const cs = getComputedStyle(span);
  measureCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = measureCtx.measureText(span.textContent ?? '');
  const r = span.getBoundingClientRect();
  // line-height 1: the font's content area sits centred in the span's box.
  const asc = m.fontBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent;
  const baseline = r.top + (r.height - (asc + desc)) / 2 + asc;
  const left = r.left - m.actualBoundingBoxLeft;
  const right = r.left + m.actualBoundingBoxRight;
  const top = baseline - m.actualBoundingBoxAscent;
  const bottom = baseline + m.actualBoundingBoxDescent;
  const fontSize = parseFloat(cs.fontSize);
  const cy = (top + bottom) / 2;
  return { cx: (left + right) / 2, cy, w: right - left, h: bottom - top, fontSize, midAbove: (baseline - cy) / fontSize };
}

export function Name({ page, color }: { page: boolean; color: string | null }) {
  // useId's characters aren't safe inside url(#…), so keep only the plain ones.
  const maskId = `mono-mask${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const h1 = useRef<HTMLHeadingElement>(null);
  const mRef = useRef<HTMLSpanElement>(null);
  const oRef = useRef<HTMLSpanElement>(null);
  const fadeRefs = useRef<HTMLSpanElement[]>([]);
  const mono = useRef<HTMLSpanElement>(null);
  const disc = useRef<SVGSVGElement>(null);
  const cut = useRef<SVGTextElement>(null);
  const wasPage = useRef(page);
  const [shown, setShown] = useState(color);

  // Where the cut-out M sits in the disc at rest (its ink centred), from the name font's metrics.
  const [midAbove, setMidAbove] = useState(0.36);
  useLayoutEffect(() => {
    const measure = () => {
      if (mRef.current) setMidAbove(glyphBox(mRef.current).midAbove);
    };
    measure();
    // A web font may still be loading on first paint; measure again with the real one.
    void document.fonts.ready.then(measure);
  }, []);

  /**
   * Fold / unfold, driven frame by frame so the M can stay a true cut-out the whole way: each
   * frame the disc's mask M is moved to wherever the flying M is, and the white M is hidden
   * wherever it overlaps the disc (in step with how solid the disc is). So the M reads as white
   * over the background and as a hole over the disc, whatever the background is.
   *
   * `t` runs 0 (name) to 1 (monogram) and carries over if the route flips mid-fold.
   */
  const fold = useRef({ t: page ? 1 : 0, raf: 0 });
  useLayoutEffect(() => {
    if (wasPage.current === page) return;
    wasPage.current = page;
    const [h, mEl, oEl, monoEl, cutEl] = [h1.current, mRef.current, oRef.current, mono.current, cut.current];
    const fades = fadeRefs.current;
    if (!h || !mEl || !oEl || !monoEl || !cutEl) return;
    const state = fold.current;
    cancelAnimationFrame(state.raf);
    const target = page ? 1 : 0;

    const clear = () => {
      for (const el of [h, mEl, oEl, monoEl, ...fades]) {
        el.style.transform = '';
        el.style.opacity = '';
      }
      mEl.style.maskImage = mEl.style.webkitMaskImage = '';
      cutEl.removeAttribute('transform');
    };
    clear();
    if (reducedMotion()) {
      state.t = target;
      return;
    }

    // Measure at rest (transforms cleared above).
    const o = glyphBox(oEl);
    const m = glyphBox(mEl);
    const mBox = mEl.getBoundingClientRect();
    const oBox = oEl.getBoundingClientRect();
    const r = monoEl.getBoundingClientRect();
    const end = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, d: r.width };
    const dO = Math.max(o.w, o.h);
    const mEndSize = (M_SIZE / 100) * end.d;
    // Each letter scales about its own ink centre.
    const mOrigin = { x: m.cx - mBox.left, y: m.cy - mBox.top };
    mEl.style.transformOrigin = `${mOrigin.x}px ${mOrigin.y}px`;
    oEl.style.transformOrigin = `${o.cx - oBox.left}px ${o.cy - oBox.top}px`;

    const frame = (t: number) => {
      const p = ease(t);
      h.style.opacity = '1';
      for (const f of fades) f.style.opacity = String(1 - ramp(t, 0, 0.35));

      // The O flies to the disc's spot and size, then hands over to the disc.
      oEl.style.transform = `translate(${(end.cx - o.cx) * p}px, ${(end.cy - o.cy) * p}px) scale(${lerp(1, end.d / dO, p)})`;
      oEl.style.opacity = String(1 - ramp(t, 0.3, 0.7));

      // The disc rides the same path, starting at the O's ink size, filling in as it goes.
      const dc = { x: lerp(o.cx, end.cx, p), y: lerp(o.cy, end.cy, p) };
      const d = lerp(dO, end.d, p);
      const solid = ramp(t, 0.1, 0.6);
      monoEl.style.transform = `translate(${dc.x - end.cx}px, ${dc.y - end.cy}px) scale(${d / end.d})`;
      monoEl.style.opacity = String(solid);

      // The M heads for the disc centre, shrinking to the cut-out's size.
      const mc = { x: lerp(m.cx, end.cx, p), y: lerp(m.cy, end.cy, p) };
      const s = lerp(m.fontSize, mEndSize, p) / m.fontSize;
      const tx = mc.x - m.cx;
      const ty = mc.y - m.cy;
      mEl.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;

      // Inside the disc the M is a hole: move the mask's M (disc units, 100 = diameter) onto it…
      const lx = ((mc.x - dc.x) / d) * 100;
      const ly = ((mc.y - dc.y) / d) * 100;
      const ls = (lerp(m.fontSize, mEndSize, p) / d) * 100 / M_SIZE;
      cutEl.setAttribute('transform', `translate(${50 + lx} ${50 + ly}) scale(${ls}) translate(-50 -50)`);

      // …and hide the white M where it overlaps the disc, as much as the disc is there.
      // The disc in the M's own (untransformed) box coordinates:
      const cx = mOrigin.x + (dc.x - mBox.left - mOrigin.x - tx) / s;
      const cy = mOrigin.y + (dc.y - mBox.top - mOrigin.y - ty) / s;
      const rad = d / 2 / s;
      const mask = `radial-gradient(circle ${rad}px at ${cx}px ${cy}px, rgba(0,0,0,${1 - solid}) ${rad}px, #000 ${rad + 0.5}px)`;
      mEl.style.maskImage = mEl.style.webkitMaskImage = mask;
    };

    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / FOLD_MS;
      last = now;
      state.t = target > state.t ? Math.min(target, state.t + dt) : Math.max(target, state.t - dt);
      if (state.t === target) {
        clear();
        return;
      }
      frame(state.t);
      state.raf = requestAnimationFrame(step);
    };
    frame(state.t);
    state.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(state.raf);
  }, [page]);

  // Page to page: spin the disc edge-on, swap the colour, spin back.
  useEffect(() => {
    // Going home keeps the last page's colour, so the disc unfolds in it rather than in white.
    if (color === shown || color === null) return;
    const el = disc.current;
    if (!el || !shown || !color || reducedMotion()) {
      setShown(color);
      return;
    }
    let cancelled = false;
    const out = el.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }], {
      duration: 180,
      easing: 'cubic-bezier(0.55, 0, 1, 0.45)',
    });
    out.finished
      .then(() => {
        if (cancelled) return;
        setShown(color);
        el.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0deg)' }], {
          duration: 420,
          easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [color, shown]);

  const fade = (i: number) => (el: HTMLSpanElement | null) => {
    if (el) fadeRefs.current[i] = el;
  };

  return (
    <a className="landing-name" {...linkTo('home')} aria-label="Mike O’Brien, home">
      <h1 ref={h1} className="name">
        <span ref={mRef}>M</span>
        <span ref={fade(0)}>ike</span> <span ref={oRef}>O</span>
        <span ref={fade(1)}>’Brien</span>
      </h1>
      <span ref={mono} className="monogram" aria-hidden="true">
        <svg ref={disc} viewBox="0 0 100 100" style={{ color: shown ?? undefined }}>
          <mask id={maskId}>
            <rect width="100" height="100" fill="white" />
            <text ref={cut} x="50" y={50 + M_SIZE * midAbove} textAnchor="middle" fontSize={M_SIZE} fill="black">
              M
            </text>
          </mask>
          <circle cx="50" cy="50" r="50" fill="currentColor" mask={`url(#${maskId})`} />
        </svg>
      </span>
    </a>
  );
}
