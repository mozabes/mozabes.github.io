# Contributing

`portfolio` is a private repo. If you can read this, you're either me or someone I asked in.

This is my personal site. The words, the art and the résumé are mine, so content changes need to come from me.

## Making changes

1. **Commit to `main`.** Small, focused commits.
2. **Content lives in arrays.** Projects are in `src/pages/Projects.tsx`, the "What I'm…" list in `src/pages/About.tsx`, links in `src/links.ts`.
3. **Keep the fallbacks working.** The terrain runs on WebGPU, then WebGL2, then a static gradient.
4. **Dev-only routes stay dev-only.** `/editor` and `/snap` must not ship.

## Checks

```bash
npm run typecheck
npm run build
```

## Expectations

It is a portfolio. It gets attention in bursts, usually right before someone is going to look at it.
