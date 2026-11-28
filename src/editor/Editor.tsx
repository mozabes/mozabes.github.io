import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, Divider, Kbd, NumberInput, Range, Switch, Text, ToastProvider, ToggleGroup, useHotkeys, useToast } from '@mozabes/ygg-ui';
import { TerrainRenderer } from '../terrain/renderer';
import {
  DEFAULT_DOC,
  EXTENT,
  HEIGHTMAP_SIZE,
  decodeHeightmap,
  encodeHeightmap,
  loadTerrainDoc,
  sampleHeightmap,
  shapeHeight,
  toTexel,
  type CameraState,
  type Shape,
  type TerrainDoc,
  type Vec3,
} from '../terrain/shape';
import './Editor.css';

type Tool = 'orbit' | 'raise' | 'lower' | 'smooth';

// Versioned: bump when the Shape model changes so old drafts don't override new defaults.
const DRAFT_KEY = 'terrain-editor-draft-v2';

const SHAPE_FIELDS: { key: keyof Shape; label: string; min: number; max: number; step: number }[] = [
  { key: 'hillX', label: 'Hill x (left/right)', min: -40, max: 60, step: 0.5 },
  { key: 'hillZ', label: 'Hill z (near/far)', min: 0, max: 55, step: 0.5 },
  { key: 'hillAmp', label: 'Hill height', min: 0, max: 20, step: 0.1 },
  { key: 'hillRx', label: 'Hill width', min: 2, max: 40, step: 0.1 },
  { key: 'hillRz', label: 'Hill depth', min: 2, max: 40, step: 0.1 },
  { key: 'hillRound', label: 'Hill top: gentle tails ↔ rounded dome', min: 0, max: 1, step: 0.01 },
  { key: 'folds', label: 'Blanket folds', min: 0, max: 4, step: 0.05 },
  { key: 'foldCount', label: 'Number of folds', min: 1, max: 12, step: 1 },
  { key: 'roll', label: 'Rolling undulations', min: 0, max: 3, step: 0.05 },
  { key: 'dome', label: 'Land curves away (dome)', min: 0, max: 0.03, step: 0.0005 },
  { key: 'climb', label: 'Tilt left/right', min: -0.6, max: 0.6, step: 0.005 },
  { key: 'tiltZ', label: 'Tilt near/far', min: -0.6, max: 0.6, step: 0.005 },
  { key: 'bendX', label: 'Bend left–right (+bowl / −dome)', min: -3, max: 3, step: 0.01 },
  { key: 'bendXCenter', label: 'Bend left–right centre', min: -40, max: 60, step: 0.5 },
  { key: 'bendZ', label: 'Bend near–far (+bowl / −dome)', min: -3, max: 3, step: 0.01 },
  { key: 'bendZCenter', label: 'Bend near–far centre', min: 0, max: 55, step: 0.5 },
  { key: 'band', label: 'Line spacing', min: 0.06, max: 1, step: 0.01 },
  { key: 'colorCycle', label: 'Lines per colour cycle', min: 3, max: 120, step: 1 },
  { key: 'colorOffset', label: 'Colour cycle start', min: 0, max: 1, step: 0.01 },
];

// ---------- camera orbit maths ----------

interface Orbit {
  yaw: number;
  pitch: number;
  dist: number;
}

function toOrbit(c: CameraState): Orbit {
  const d = [c.eye[0] - c.target[0], c.eye[1] - c.target[1], c.eye[2] - c.target[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  return { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / dist), dist };
}

function fromOrbit(target: Vec3, o: Orbit): Vec3 {
  const c = Math.cos(o.pitch);
  return [target[0] + o.dist * c * Math.sin(o.yaw), target[1] + o.dist * Math.sin(o.pitch), target[2] + o.dist * c * Math.cos(o.yaw)];
}

const round = (n: number, p = 2) => Math.round(n * 10 ** p) / 10 ** p;

function EditorInner() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<TerrainRenderer | null>(null);
  const mapRef = useRef(new Float32Array(HEIGHTMAP_SIZE * HEIGHTMAP_SIZE));
  const undoRef = useRef<Float32Array<ArrayBuffer>[]>([]);
  const { toast } = useToast();

  const [ready, setReady] = useState(false);
  const [camera, setCamera] = useState<CameraState>(DEFAULT_DOC.camera);
  const [shape, setShape] = useState<Shape>(DEFAULT_DOC.shape);
  const [tool, setTool] = useState<Tool>('orbit');
  const [radius, setRadius] = useState(5);
  const [strength, setStrength] = useState(0.35);
  const [waves, setWaves] = useState(false);
  const [dirty, setDirty] = useState(false);

  // ---------- setup ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    (async () => {
      const saved = await loadTerrainDoc();
      let doc: TerrainDoc = saved;
      try {
        const draft = localStorage.getItem(DRAFT_KEY);
        if (draft) {
          // Older drafts may lack newer fields; fill them from the defaults.
          const d = JSON.parse(draft) as Partial<TerrainDoc>;
          doc = { ...saved, ...d, version: 1, camera: { ...DEFAULT_DOC.camera, ...d.camera }, shape: { ...DEFAULT_DOC.shape, ...d.shape } };
        }
      } catch {
        /* no draft */
      }
      mapRef.current = decodeHeightmap(doc.heightmap);
      const r = await TerrainRenderer.create(canvas, doc.camera, doc.shape, mapRef.current, { fadeIn: 0.3, animate: false });
      if (disposed) return r?.destroy();
      if (!r) return toast({ variant: 'danger', title: 'WebGPU unavailable', message: 'The editor needs WebGPU.' });
      rendererRef.current = r;
      setCamera(doc.camera);
      setShape(doc.shape);
      setReady(true);
    })();
    return () => {
      disposed = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, [toast]);

  // Push state into the renderer and keep a local draft.
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.camera = camera;
    r.shape = shape;
    r.animate = waves;
  }, [camera, shape, waves]);

  const docNow = useCallback(
    (withMap = true): TerrainDoc => ({ version: 1, camera, shape, ...(withMap ? { heightmap: encodeHeightmap(mapRef.current) } : {}) }),
    [camera, shape],
  );

  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(docNow()));
      } catch {
        /* storage full or blocked */
      }
    }, 400);
    return () => clearTimeout(id);
  }, [ready, docNow, dirty]);

  // ---------- picking + sculpting ----------
  const pick = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const r = rendererRef.current;
      const canvas = canvasRef.current;
      if (!r || !canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const { origin, dir } = r.ray(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
      const h = (x: number, z: number) => shapeHeight(shape, x, z, r.time) + sampleHeightmap(mapRef.current, x, z);
      let t = 0.5;
      let prev = t;
      for (let i = 0; i < 600 && t < 400; i++) {
        const x = origin[0] + dir[0] * t;
        const y = origin[1] + dir[1] * t;
        const z = origin[2] + dir[2] * t;
        const d = y - h(x, z);
        if (d < 0) {
          // Refine between the last two samples.
          let lo = prev;
          let hi = t;
          for (let k = 0; k < 20; k++) {
            const m = (lo + hi) / 2;
            const yy = origin[1] + dir[1] * m;
            if (yy < h(origin[0] + dir[0] * m, origin[2] + dir[2] * m)) hi = m;
            else lo = m;
          }
          const x2 = origin[0] + dir[0] * hi;
          const z2 = origin[2] + dir[2] * hi;
          if (x2 < EXTENT.xMin || x2 > EXTENT.xMax || z2 < EXTENT.zMin || z2 > EXTENT.zMax) return null;
          return [x2, z2];
        }
        prev = t;
        t += Math.max(0.05, d * 0.4);
      }
      return null;
    },
    [shape],
  );

  const stamp = useCallback(
    (x: number, z: number) => {
      const map = mapRef.current;
      const [cu, cv] = toTexel(x, z);
      const texelsPerUnit = (HEIGHTMAP_SIZE - 1) / (EXTENT.xMax - EXTENT.xMin);
      const rt = radius * texelsPerUnit * 1.6;
      const sign = tool === 'lower' ? -1 : 1;
      const src = tool === 'smooth' ? map.slice() : map;
      for (let v = Math.max(0, Math.floor(cv - rt)); v <= Math.min(HEIGHTMAP_SIZE - 1, Math.ceil(cv + rt)); v++) {
        for (let u = Math.max(0, Math.floor(cu - rt)); u <= Math.min(HEIGHTMAP_SIZE - 1, Math.ceil(cu + rt)); u++) {
          // Height-map texels aren't square in world units (x and z extents differ); measure in world.
          const wx = EXTENT.xMin + (u / (HEIGHTMAP_SIZE - 1)) * (EXTENT.xMax - EXTENT.xMin);
          const wz = EXTENT.zMin + (v / (HEIGHTMAP_SIZE - 1)) * (EXTENT.zMax - EXTENT.zMin);
          const d2 = ((wx - x) ** 2 + (wz - z) ** 2) / (radius * radius);
          if (d2 > 2.5) continue;
          const falloff = Math.exp(-d2 * 2);
          const i = v * HEIGHTMAP_SIZE + u;
          if (tool === 'smooth') {
            let sum = 0;
            let n = 0;
            for (let dv = -2; dv <= 2; dv++)
              for (let du = -2; du <= 2; du++) {
                const uu = u + du;
                const vv = v + dv;
                if (uu < 0 || vv < 0 || uu >= HEIGHTMAP_SIZE || vv >= HEIGHTMAP_SIZE) continue;
                sum += src[vv * HEIGHTMAP_SIZE + uu];
                n++;
              }
            map[i] += (sum / n - map[i]) * falloff * strength;
          } else {
            map[i] += sign * falloff * strength * 0.12;
          }
        }
      }
      rendererRef.current?.setHeightmap(map);
    },
    [radius, strength, tool],
  );

  // ---------- pointer ----------
  const drag = useRef<{ mode: 'orbit' | 'pan' | 'sculpt'; x: number; y: number; orbit: Orbit; target: Vec3 } | null>(null);

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const mode = e.button === 2 || e.shiftKey ? 'pan' : tool === 'orbit' || e.button === 1 || e.altKey ? 'orbit' : 'sculpt';
    drag.current = { mode, x: e.clientX, y: e.clientY, orbit: toOrbit(camera), target: [...camera.target] };
    if (mode === 'sculpt') {
      undoRef.current = [...undoRef.current.slice(-24), mapRef.current.slice()];
      const hit = pick(e.clientX, e.clientY);
      if (hit) stamp(hit[0], hit[1]);
      setDirty((d) => !d);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = rendererRef.current;
    const hit = tool !== 'orbit' ? pick(e.clientX, e.clientY) : null;
    if (r) r.brush = hit ? { x: hit[0], z: hit[1], radius } : null;
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (d.mode === 'orbit') {
      const pitch = Math.min(1.5, Math.max(-0.2, d.orbit.pitch + dy * 0.005));
      setCamera((c) => ({ ...c, eye: fromOrbit(c.target, { ...d.orbit, yaw: d.orbit.yaw + dx * 0.005, pitch }) }));
    } else if (d.mode === 'pan') {
      const o = d.orbit;
      const scale = o.dist * 0.0015;
      // Screen-right and screen-forward on the ground plane (the view's right is up × forward).
      const right: Vec3 = [-Math.cos(o.yaw), 0, Math.sin(o.yaw)];
      const fwd: Vec3 = [-Math.sin(o.yaw), 0, -Math.cos(o.yaw)];
      // Grab-to-pan: the land follows the cursor. Dragging right moves the camera left (-right);
      // dragging down (dy > 0) moves it forward (+fwd), which slides the land down the screen.
      const target: Vec3 = [d.target[0] - right[0] * dx * scale + fwd[0] * dy * scale, d.target[1], d.target[2] - right[2] * dx * scale + fwd[2] * dy * scale];
      setCamera((c) => ({ ...c, target, eye: fromOrbit(target, o) }));
    } else if (hit) {
      stamp(hit[0], hit[1]);
    }
  };

  const onPointerUp = () => {
    if (drag.current?.mode === 'sculpt') setDirty((d) => !d);
    drag.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    setCamera((c) => {
      const o = toOrbit(c);
      return { ...c, eye: fromOrbit(c.target, { ...o, dist: Math.min(200, Math.max(3, o.dist * Math.exp(e.deltaY * 0.001))) }) };
    });
  };

  const undo = useCallback(() => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    mapRef.current = prev;
    rendererRef.current?.setHeightmap(prev);
    setDirty((d) => !d);
  }, []);

  useHotkeys({
    '1': () => setTool('orbit'),
    '2': () => setTool('raise'),
    '3': () => setTool('lower'),
    '4': () => setTool('smooth'),
    '[': () => setRadius((r) => Math.max(0.5, round(r / 1.2, 1))),
    ']': () => setRadius((r) => Math.min(30, round(r * 1.2, 1))),
    'mod+z': undo,
  });

  // ---------- actions ----------
  const save = async () => {
    const res = await fetch('/__editor/save', { method: 'POST', body: JSON.stringify(docNow()) });
    if (res.ok) {
      localStorage.removeItem(DRAFT_KEY);
      toast({ variant: 'success', title: 'Saved to the site', message: 'public/terrain.json updated. Reload / to see it.' });
    } else {
      toast({ variant: 'danger', title: 'Save failed', message: await res.text() });
    }
  };

  const download = () => {
    const blob = new Blob([JSON.stringify(docNow(), null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'terrain.json' });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(docNow(false), null, 2));
    toast({ title: 'Copied camera + shape', message: 'Sculpting isn’t included; use Save or Download for that.' });
  };

  const resetSculpt = () => {
    undoRef.current = [...undoRef.current.slice(-24), mapRef.current.slice()];
    mapRef.current = new Float32Array(HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
    rendererRef.current?.setHeightmap(mapRef.current);
    setDirty((d) => !d);
  };

  const revert = async () => {
    localStorage.removeItem(DRAFT_KEY);
    const doc = await loadTerrainDoc();
    mapRef.current = decodeHeightmap(doc.heightmap);
    rendererRef.current?.setHeightmap(mapRef.current);
    setCamera(doc.camera);
    setShape(doc.shape);
    toast({ title: 'Reverted to the saved terrain' });
  };

  const setVec = (which: 'eye' | 'target', i: number, v: number) =>
    setCamera((c) => {
      const next: Vec3 = [...c[which]];
      next[i] = v;
      return { ...c, [which]: next };
    });

  return (
    <div className="editor">
      <canvas
        ref={canvasRef}
        className={`editor-canvas tool-${tool}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => rendererRef.current && (rendererRef.current.brush = null)}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div className="editor-toolbar">
        <ToggleGroup
          aria-label="Tool"
          value={tool}
          onChange={(v) => setTool(v as Tool)}
          options={[
            { value: 'orbit', label: 'Camera' },
            { value: 'raise', label: 'Raise' },
            { value: 'lower', label: 'Lower' },
            { value: 'smooth', label: 'Smooth' },
          ]}
        />
        <Text size="xSmall" tone="faint" className="editor-hint">
          {tool === 'orbit' ? 'Drag to orbit · right-drag to pan · scroll to zoom' : 'Drag to sculpt · alt-drag to orbit · right-drag to pan · '}
          {tool !== 'orbit' && (
            <>
              <Kbd>[</Kbd> <Kbd>]</Kbd> size · <Kbd>⌘Z</Kbd> undo
            </>
          )}
        </Text>
      </div>

      <aside className="editor-panel">
        <Text as="h2" size="large" weight="semibold" tone="strong">
          Terrain
        </Text>

        <section className="editor-section">
          <Text size="small" weight="semibold" tone="muted">
            Brush
          </Text>
          <Range label="Size" min={0.5} max={30} step={0.1} value={radius} format={(v) => v.toFixed(1)} onChange={(e) => setRadius(Number(e.target.value))} />
          <Range label="Strength" min={0.02} max={1} step={0.01} value={strength} format={(v) => v.toFixed(2)} onChange={(e) => setStrength(Number(e.target.value))} />
          <div className="editor-row">
            <Button size="small" variant="neutral" onClick={undo}>
              Undo
            </Button>
            <Button size="small" variant="neutral" onClick={resetSculpt}>
              Clear sculpting
            </Button>
          </div>
        </section>

        <Divider spacing="small" />

        <section className="editor-section">
          <Text size="small" weight="semibold" tone="muted">
            Shape
          </Text>
          {SHAPE_FIELDS.map((f) => (
            <Range
              key={f.key}
              label={f.label}
              min={f.min}
              max={f.max}
              step={f.step}
              value={shape[f.key]}
              format={(v) => String(round(v, 4))}
              onChange={(e) => setShape((s) => ({ ...s, [f.key]: Number(e.target.value) }))}
            />
          ))}
          <Switch label="Preview waves moving" checked={waves} onChange={(e) => setWaves(e.target.checked)} />
        </section>

        <Divider spacing="small" />

        <section className="editor-section">
          <Text size="small" weight="semibold" tone="muted">
            Camera
          </Text>
          {(['eye', 'target'] as const).map((which) => (
            <div key={which} className="editor-vec">
              <Text size="xSmall" tone="faint">
                {which === 'eye' ? 'Position' : 'Looking at'}
              </Text>
              <div className="editor-vec-fields">
                {[0, 1, 2].map((i) => (
                  <NumberInput key={i} size="small" step={0.5} value={round(camera[which][i])} aria-label={`${which} ${'xyz'[i]}`} onChange={(v) => setVec(which, i, v)} />
                ))}
              </div>
            </div>
          ))}
          <Range label="Lens (focal)" min={0.8} max={5} step={0.05} value={camera.focal} format={(v) => v.toFixed(2)} onChange={(e) => setCamera((c) => ({ ...c, focal: Number(e.target.value) }))} />
        </section>

        <Divider spacing="small" />

        <section className="editor-section">
          <Button variant="primary" block onClick={save} disabled={!ready}>
            Save to site
          </Button>
          <div className="editor-row">
            <Button size="small" variant="neutral" onClick={download}>
              Download
            </Button>
            <Button size="small" variant="neutral" onClick={copy}>
              Copy JSON
            </Button>
            <Button size="small" variant="neutral" onClick={revert}>
              Revert
            </Button>
          </div>
          <Text size="xSmall" tone="faint">
            Work in progress is kept in this browser until you save. Saving writes public/terrain.json, which the site loads.
          </Text>
        </section>
      </aside>
    </div>
  );
}

export default function Editor() {
  return (
    <ToastProvider position="bottom-start">
      <EditorInner />
    </ToastProvider>
  );
}
