# portfolio

The landing page at mikeobrien.io: an intro ("Hi! / I'm Mike / O'Brien", white type with the O as a
window onto the page) that flies through the O, revealing a WebGPU raymarched terrain drawn as
glowing topographic contour lines. Name top-left, GitHub / LinkedIn / email bottom-right.

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # dist/, served statically by ygg-platform
```

- `src/intro/` — SVG-mask intro and the fly-through. Timings in `T` at the top of `Intro.tsx`.
- `src/terrain/terrain.wgsl` — the terrain; `Terrain.tsx` drives it (pointer dent, fade-in,
  visibility pause). Browsers without WebGPU get a static gradient.
- `src/links.ts` — where the buttons point.

UI components come from `@mozabes/ygg-ui` (sibling repo, installed from its packed tarball).
