import * as THREE from "three";
import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Knows what is still being downloaded, and gets a floor ready to be shown. Everything that would
 * stall the picture (shaders, image uploads, reflections) happens in `prepare`, behind the loading
 * cover of `WorldScene`.
 */

// ---------- downloads ----------
const manager = THREE.DefaultLoadingManager;
const listeners = new Set<() => void>();
let open = 0;
const count = (by: number) => {
  const was = open > 0;
  open += by;
  if (was !== open > 0) for (const l of listeners) l();
};
// Every three.js loader reports here, `useLoader` included.
const { itemStart, itemEnd } = manager;
manager.itemStart = (url) => {
  count(1);
  itemStart(url);
};
manager.itemEnd = (url) => {
  itemEnd(url);
  count(-1);
};

/** Counts something the loaders of three.js do not know about. */
export function track<T>(name: string, work: Promise<T>): Promise<T> {
  manager.itemStart(name);
  const end = () => manager.itemEnd(name);
  work.then(end, end);
  return work;
}

/** True while models or pictures are on their way. */
export function useDownloading(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open > 0,
  );
}

// ---------- parts of a floor that need preparing ----------
const variants = new Set<() => () => void>();
const finishers = new Set<() => void>();

/** For parts that show up later: `show` makes them visible and returns how to undo that, so their shaders exist in time. */
export function usePrepared(show: () => () => void): void {
  const latest = useRef(show);
  latest.current = show;
  useEffect(() => {
    const variant = () => latest.current();
    variants.add(variant);
    return () => void variants.delete(variant);
  }, []);
}

/** Runs `finish` when the floor is complete but still covered. */
export function useFinish(finish: () => void): void {
  const latest = useRef(finish);
  latest.current = finish;
  useEffect(() => {
    const run = () => latest.current();
    finishers.add(run);
    return () => void finishers.delete(run);
  }, []);
}

// ---------- preparing ----------
interface Program {
  isReady(): boolean;
  usedTimes: number;
  cacheKey: string;
}
type Drawn = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
/** A slow connection does not keep the guest waiting for the last plant. */
const PATIENCE_MS = 9000;
/** Loads follow each other (model, then its pictures): calm for this many frames means done. */
const CALM_FRAMES = 4;
/** Work per frame, so the page still answers. */
const BUDGET_MS = 12;
const kept = new WeakSet<object>();

/** One object per kind of material and drawing; parts merged into a batch are never drawn themselves. */
function drawn(scene: THREE.Scene): Drawn[] {
  const out = new Map<string, Drawn>();
  scene.traverse((o) => {
    const mesh = o as Drawn;
    if (!mesh.material || o.userData["merged"]) return;
    const id = [mesh.material].flat().map((m) => m.uuid).join();
    out.set(`${id}|${mesh instanceof THREE.InstancedMesh}|${mesh instanceof THREE.SkinnedMesh}|${mesh.receiveShadow}`, mesh);
  });
  return [...out.values()];
}

export interface Stage {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  /** Draws one frame while the render loop rests. */
  draw: () => void;
}

export async function prepare({ gl, scene, camera, draw }: Stage, gone: () => boolean): Promise<void> {
  const until = performance.now() + PATIENCE_MS;
  const late = () => gone() || performance.now() > until;
  // Asking for the log makes the browser wait for each shader; only useful to developers.
  gl.debug.checkShaderErrors = import.meta.env.DEV;

  for (let calm = 0; calm < CALM_FRAMES && !late(); ) {
    await frame();
    calm = open === 0 ? calm + 1 : 0;
  }
  if (gone()) return;

  // Ask for all shaders at once: the browser then builds them side by side, off the main thread.
  const objects = drawn(scene);
  const parts = new THREE.Object3D();
  parts.traverse = (visit) => objects.forEach(visit);
  parts.traverseVisible = () => {};
  const compile = () => void gl.compile(parts, camera, scene);
  for (const show of variants) {
    const undo = show();
    try {
      compile();
    } finally {
      undo();
    }
  }
  // Pictures drawn for reflections use the same materials without tone mapping.
  const target = new THREE.WebGLRenderTarget(1, 1), before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  compile();
  gl.setRenderTarget(before);
  target.dispose();
  compile();
  const programs = () => (gl.info.programs ?? []) as unknown as Program[];
  while (programs().some((p) => !p.isReady()) && !late()) await frame();
  if (gone()) return;
  // Keep them: three.js throws a shader away with its last material, and the next visit would build it again.
  for (const p of programs()) {
    // Hand-written shaders get a new number with every material (the key starts with it): an old one is never found again.
    if (kept.has(p) || /^\d/.test(p.cacheKey)) continue;
    kept.add(p);
    p.usedTimes++;
  }

  const textures = new Set<THREE.Texture>();
  for (const o of objects) for (const m of [o.material].flat()) for (const value of Object.values(m)) if (value instanceof THREE.Texture && !value.isRenderTargetTexture && !(value instanceof THREE.VideoTexture) && value.image) textures.add(value);
  await Promise.all([...textures].map((t) => t.image instanceof HTMLImageElement && t.image.decode().catch(() => undefined)));
  let since = performance.now();
  for (const t of textures) {
    if (gone()) return;
    gl.initTexture(t);
    if (performance.now() - since < BUDGET_MS) continue;
    await frame();
    since = performance.now();
  }

  // The first frame builds what is left (shadow shaders, geometry). The second reflection includes light from the first.
  for (const step of [draw, finish, finish, draw, draw]) {
    await frame();
    if (gone()) return;
    step();
  }
  if (open > 0) void afterDownloads(gone);
}

const finish = () => finishers.forEach((f) => f());

async function afterDownloads(gone: () => boolean): Promise<void> {
  while (open > 0 && !gone()) await new Promise((r) => setTimeout(r, 400));
  if (!gone()) finish();
}
