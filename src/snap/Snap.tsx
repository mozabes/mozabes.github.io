import { useEffect, useRef } from 'react';
import { TerrainRenderer, type Renderer } from '../terrain/renderer';
import { DEFAULT_DOC, decodeHeightmap, loadTerrainDoc, normalizeDoc, type TerrainDoc } from '../terrain/shape';

/**
 * Dev-only /snap: renders the terrain off-screen and paints the pixels into a 2D canvas, so a
 * headless browser (which can't present a WebGPU canvas) can screenshot it.
 *
 *   /snap                      the saved terrain (public/terrain.json)
 *   /snap?default              DEFAULT_DOC
 *   /snap?doc={"shape":{…}}    overrides on top of either (URL-encoded JSON, partial)
 */
export default function Snap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const out = ref.current;
    if (!out) return;
    let renderer: Renderer | null = null;
    let disposed = false;
    (async () => {
      const q = new URLSearchParams(location.search);
      const base: TerrainDoc = q.has('default') ? DEFAULT_DOC : await loadTerrainDoc();
      const over = JSON.parse(q.get('doc') || '{}') as Partial<TerrainDoc>;
      const doc = normalizeDoc({ ...base, ...over, camera: { ...base.camera, ...over.camera }, shape: { ...base.shape, ...over.shape }, version: 2 });
      const hidden = document.createElement('canvas');
      hidden.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;visibility:hidden`;
      document.body.appendChild(hidden);
      renderer = await TerrainRenderer.create(hidden, doc.camera, doc.shape, decodeHeightmap(doc.heightmap), { fadeIn: 0.001, animate: false, offscreen: true });
      if (!renderer || disposed) return;
      await new Promise((r) => setTimeout(r, 500));
      const img = await renderer.capture();
      out.width = img.width;
      out.height = img.height;
      out.getContext('2d')!.putImageData(img, 0, 0);
      const name = q.get('name') ?? 'snap';
      await fetch(`/__editor/snap?name=${encodeURIComponent(name)}`, { method: 'POST', body: out.toDataURL('image/png') });
      document.title = 'snap-ready';
    })().catch((e) => console.error('snap failed', e));
    return () => {
      disposed = true;
      renderer?.destroy();
    };
  }, []);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', background: '#000' }} />;
}
