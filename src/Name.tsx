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
const M_SIZE = 46;
const FOLD_MS = 1000;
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
  const wasPage = useRef(page);
  const [shown, setShown] = useState(color);

  // Fold / unfold between the name and the monogram.
  useLayoutEffect(() => {
    if (wasPage.current === page) return;
    wasPage.current = page;
    const els = [h1.current, mRef.current, oRef.current, mono.current];
    if (els.some((e) => !e) || reducedMotion()) return;

    const o = glyphBox(oRef.current!);
    const m = glyphBox(mRef.current!);
    const monoRect = mono.current!.getBoundingClientRect();

    // The O's ink as a disc: the monogram starts there, at that size.
    const d = Math.max(o.w, o.h);
    const s = d / monoRect.width;
    const discAtO = `translate(${o.cx - (monoRect.left + monoRect.width / 2)}px, ${o.cy - (monoRect.top + monoRect.height / 2)}px) scale(${s})`;

    // The text M, moved and scaled to where the cut-out M sits inside that disc.
    const mScale = ((M_SIZE / 100) * d) / m.fontSize;
    const mRect = mRef.current!.getBoundingClientRect();
    mRef.current!.style.transformOrigin = `${m.cx - mRect.left}px ${m.cy - mRect.top}px`;
    const mInO = `translate(${o.cx - m.cx}px, ${o.cy - m.cy}px) scale(${mScale})`;

    const opts: KeyframeAnimationOptions = {
      duration: FOLD_MS,
      direction: page ? 'normal' : 'reverse',
      easing: 'linear',
    };
    const ease = 'cubic-bezier(0.65, 0, 0.35, 1)';
    const spring = 'cubic-bezier(0.34, 1.3, 0.64, 1)';

    for (const f of fadeRefs.current) {
      f.animate([{ opacity: 1 }, { opacity: 0, offset: 0.22 }, { opacity: 0 }], opts);
    }
    mRef.current!.animate(
      [{ transform: 'none', easing: ease }, { transform: mInO, offset: 0.4 }, { transform: mInO }],
      opts,
    );
    h1.current!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.44 }, { opacity: 0, offset: 0.56 }, { opacity: 0 }], opts);
    mono.current!.animate(
      [
        { opacity: 0, transform: discAtO },
        { opacity: 0, transform: discAtO, offset: 0.4 },
        { opacity: 1, transform: discAtO, offset: 0.54, easing: page ? spring : ease },
        { opacity: 1, transform: 'none' },
      ],
      opts,
    );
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
            <text x="50" y={50 + M_SIZE * 0.36} textAnchor="middle" fontSize={M_SIZE} fill="black">
              M
            </text>
          </mask>
          <circle cx="50" cy="50" r="50" fill="currentColor" mask={`url(#${maskId})`} />
        </svg>
      </span>
    </a>
  );
}
