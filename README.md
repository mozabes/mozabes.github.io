# portfolio

The personal site at mikeobrien.io. An intro ("Hi! / I'm Mike / O'Brien", white type with the O as a
window onto the page) flies through the O, revealing a raymarched terrain drawn as glowing
topographic contour lines. Name top-left, GitHub / LinkedIn / email bottom-right. From there the
nav leads to About, Projects, Art and Work; the terrain lowers on a spring as a page opens.

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # dist/
```

- `src/intro/`: SVG-mask intro and the fly-through. Timings in `T` at the top of `Intro.tsx`.
- `src/terrain/`: `terrain.wgsl` (WebGPU) with a WebGL2 fallback (`terrain.glsl`,
  `renderer-gl.ts`); browsers with neither get a static gradient. `Terrain.tsx` drives it (pointer
  dent, fade-in, visibility pause). The shape is saved in `public/terrain.json`.
- `src/pages/`: the pages. `Projects.tsx` holds the project list and `About.tsx` the
  "What I'm…" list; edit those arrays to change the content.
- `src/route.ts`: client-side routing (`/about`, `/projects`, `/art`, `/work`) with pushState, no router.
- `src/links.ts`: where the buttons point.
- `src/pages/Work.tsx`: the highlight reel (one line, headline numbers and media per role; media
  files in `public/work/`). Its download button serves `public/resume.pdf`, built from the data in
  `scripts/resume.mjs` with `npm run resume` (headless chromium). The PDF is public, so no street
  address or phone.

Dev-only routes, dropped from production builds:

- `/editor`: terrain editor (shape, orbit, pan, tilt, bend); saves to `public/terrain.json`.
- `/snap`: renders the terrain off-screen into a 2D canvas so a headless browser can screenshot it.

UI components come from `@mozabes/ygg-ui`, linked as a folder at `../ygg-ui`; build it first (`yarn build`).

This is the `mozabes/mozabes.github.io` repo. A push to `main` builds and publishes
https://mikeobrien.io (`.github/workflows/pages.yml`).
