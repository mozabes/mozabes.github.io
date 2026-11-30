/**
 * The terrain's pastel spectrum (palette() in terrain.wgsl / terrain.glsl) as CSS colours, so page
 * accents match the contour lines. Hue 0 red, 0.33 green, 0.66 blue, wrapping.
 */
export function pastel(h: number): string {
  const k = h - Math.floor(h);
  const ch = (o: number) => {
    const x = Math.min(1, Math.max(0, Math.abs(((k + o) % 1) * 6 - 3) - 1));
    const c = x * x * (3 - 2 * x);
    return Math.round((1 + (c - 1) * 0.68) * 255);
  };
  return `rgb(${ch(0)}, ${ch(2 / 3)}, ${ch(1 / 3)})`;
}

/** Hues for page accents: the terrain's starting hue, then evenly round the wheel for `n` items. */
export const accent = (i: number, n = 4) => pastel(0.73 + i / n);
