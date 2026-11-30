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

interface Glyph {
  cx: number;
  cy: number;
  w: number;
  h: number;
  fontSize: number;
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
  return { cx: (left + right) / 2, cy: (top + bottom) / 2, w: right - left, h: bottom - top, fontSize: parseFloat(cs.fontSize) };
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

  // Fold / unfold between the name and the monogram.
  useLayoutEffect(() => {
    if (wasPage.current === page) return;
    wasPage.current = page;
    const els = [h1.current, mRef.current, oRef.current, mono.current, cut.current];
    if (els.some((e) => !e) || reducedMotion()) return;

    const o = glyphBox(oRef.current!);
    const m = glyphBox(mRef.current!);
    const r = mono.current!.getBoundingClientRect();
    const end = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, d: r.width };

    // Everything travels together on one curve: the O flies to the disc's spot and grows or
    // shrinks to its size, the disc rides along with it (starting at the O's ink size), and the
    // M heads straight for the disc centre while shrinking to the cut-out's size. Because every
    // transform shares the same progress, the M glides into the O on the way, not before.
    const dO = Math.max(o.w, o.h);
    const pin = (el: HTMLElement, g: Glyph) => {
      const b = el.getBoundingClientRect();
      el.style.transformOrigin = `${g.cx - b.left}px ${g.cy - b.top}px`;
    };
    pin(oRef.current!, o);
    pin(mRef.current!, m);
    const oEnd = `translate(${end.cx - o.cx}px, ${end.cy - o.cy}px) scale(${end.d / dO})`;
    const mEnd = `translate(${end.cx - m.cx}px, ${end.cy - m.cy}px) scale(${((M_SIZE / 100) * end.d) / m.fontSize})`;
    const discStart = `translate(${o.cx - end.cx}px, ${o.cy - end.cy}px) scale(${dO / end.d})`;

    const dir: PlaybackDirection = page ? 'normal' : 'reverse';
    const move: KeyframeAnimationOptions = { duration: FOLD_MS, direction: dir, easing: 'cubic-bezier(0.55, 0, 0.15, 1)' };
    const fade: KeyframeAnimationOptions = { duration: FOLD_MS, direction: dir, easing: 'linear' };

    // Motion: one easing for every transform.
    oRef.current!.animate([{ transform: 'none' }, { transform: oEnd }], move);
    mRef.current!.animate([{ transform: 'none' }, { transform: mEnd }], move);
    mono.current!.animate([{ transform: discStart }, { transform: 'none' }], move);

    // Opacity, on its own linear clock so it never bends the motion: the rest of the name melts
    // away early, the disc fills in over the O as it flies, and the white M hands over to the
    // cut-out just before landing.
    for (const f of fadeRefs.current) {
      f.animate([{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }], fade);
    }
    mono.current!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.1 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], fade);
    oRef.current!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], fade);
    // The disc stays solid in flight (its cut-out hidden), so there's only ever one M on screen;
    // the white M hands over to the cut-out in the last stretch, once it's sitting in place.
    mRef.current!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0, offset: 0.92 }, { opacity: 0 }], fade);
    cut.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1, offset: 0.92 }, { opacity: 1 }], fade);
    // The heading itself is hidden on pages; keep it visible while its letters are in flight.
    h1.current!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.99 }, { opacity: 0 }], fade);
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
            <text ref={cut} x="50" y={50 + M_SIZE * 0.36} textAnchor="middle" fontSize={M_SIZE} fill="black">
              M
            </text>
          </mask>
          <circle cx="50" cy="50" r="50" fill="currentColor" mask={`url(#${maskId})`} />
        </svg>
      </span>
    </a>
  );
}
