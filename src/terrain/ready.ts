/**
 * Resolves once the terrain has drawn its first frame (or given up and shown the static
 * fallback). The intro waits on it so its words don't stutter while shaders compile, which
 * blocks the main thread on phones.
 */
let resolve!: () => void;
export const terrainReady = new Promise<void>((r) => (resolve = r));
export const markTerrainReady = () => resolve();

/** Phones and tablets: no hover, a finger for a pointer. */
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(hover: hover)').matches;
