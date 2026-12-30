import * as THREE from "three";
import { REALISTIC } from "./realistic";
import manifest from "./lightmaps.json";

/**
 * Baked lighting. The ceiling lamps of enclosed zones never change, so their light (with soft
 * shadows and one bounce) and the ambient occlusion are ray traced ahead of time into two small
 * images per zone. At run time the zone's lamps are switched off and every static part reads the
 * result from a second UV set instead of paying for each lamp in every pixel.
 *
 * `/bake.html` on the dev server regenerates the images (see docs/RENDERING.md). The unwrap is
 * deterministic; its signature is stored with the bake, so a changed room falls back to its live
 * lamps until it is baked again instead of showing misplaced light.
 */
type Room = "annex" | "lab" | "plant";
/** Rooms are furnished differently in the realistic look, so they have a second bake there. */
export type Zone = Room | `${Room}-real` | "lobby";
export const zoneName = (name: Room | "lobby"): Zone => (REALISTIC && name !== "lobby" ? `${name}-real` : name);

/** Marks the root of a baked zone: `<group userData={zone("lab")}>`. */
export const zone = (name: Room | "lobby") => ({ zone: zoneName(name) });

interface Baked {
  signature: string;
  width: number;
  height: number;
  /** Irradiance represented by a white texel. */
  range: number;
  /** Mean irradiance, used to light things that move. */
  fill: [number, number, number];
}
const BAKED = manifest as unknown as Partial<Record<Zone, Baked>>;

/** Texels per metre. Lamp light is soft, so this is plenty. */
const DENSITY: Record<Zone, number> = { annex: 12, lab: 11, plant: 12, "annex-real": 9, "lab-real": 8, "plant-real": 8, lobby: 6 };
const WIDTH = 1024;

export type LitMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export interface Chart {
  mesh: LitMesh;
  start: number;
  count: number;
  w: number;
  h: number;
  x: number;
  y: number;
  u0: number;
  v0: number;
  du: number;
  dv: number;
}
export interface Unwrap {
  charts: Chart[];
  width: number;
  height: number;
  signature: string;
  lamps: THREE.PointLight[];
  /** Glowing rectangles: the ceiling panels and window walls of the lobby. */
  panels: THREE.RectAreaLight[];
  /** Lit meshes that move (doors, bottles) or are cut-out foliage: they get the zone's mean light. */
  loose: LitMesh[];
}

function litMaterial(o: THREE.Object3D): o is LitMesh {
  return o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material instanceof THREE.MeshStandardMaterial;
}

/** Collects a zone's static surfaces and packs one rectangle per flat or curved face into an atlas. */
export function unwrapZone(root: THREE.Object3D, name: Zone): Unwrap {
  const charts: Chart[] = [], lamps: THREE.PointLight[] = [], panels: THREE.RectAreaLight[] = [], loose: LitMesh[] = [];
  root.updateWorldMatrix(true, true);
  const walk = (o: THREE.Object3D, moving: boolean) => {
    // A zone inside this one (the annex behind the lobby) has its own bake.
    if (o !== root && o.userData["zone"]) return;
    // `fixed` LIVE objects only toggle visibility (walls that hide), so they can be baked.
    const live = moving || (o !== root && !!o.userData["live"] && !o.userData["fixed"]);
    if (o instanceof THREE.PointLight) lamps.push(o);
    else if (o instanceof THREE.RectAreaLight) panels.push(o);
    else if (litMaterial(o) && !o.userData["batched"]) {
      const m = o.material;
      const bakeable = !live && !m.transparent && m.alphaTest === 0 && !(o instanceof THREE.InstancedMesh) && !!o.geometry.getAttribute("uv") && o.matrixWorld.determinant() > 0;
      if (bakeable) chartsOf(o, name, charts);
      else loose.push(o);
    }
    for (const child of o.children) walk(child, live);
  };
  walk(root, false);

  const order = charts.map((_, i) => i).sort((a, b) => charts[b]!.h - charts[a]!.h || charts[b]!.w - charts[a]!.w || a - b);
  let x = 0, y = 0, shelf = 0;
  for (const i of order) {
    const c = charts[i]!;
    if (x + c.w + 1 > WIDTH) {
      x = 0;
      y += shelf + 1;
      shelf = 0;
    }
    c.x = x;
    c.y = y;
    x += c.w + 1;
    shelf = Math.max(shelf, c.h);
  }
  const height = Math.ceil((y + shelf + 1) / 64) * 64;
  let h = 2166136261;
  for (const c of charts) {
    c.mesh.updateMatrixWorld();
    const e = c.mesh.matrixWorld.elements;
    for (const v of [c.w, c.h, c.x, c.y, Math.round(e[12]! * 10 + 0.01), Math.round(e[13]! * 10 + 0.01), Math.round(e[14]! * 10 + 0.01)]) h = Math.imul(h ^ (v | 0), 16777619);
  }
  return { charts, width: WIDTH, height, signature: `${charts.length}-${(h >>> 0).toString(16)}`, lamps, panels, loose };
}

const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
function chartsOf(mesh: LitMesh, name: Zone, out: Chart[]) {
  const g = mesh.geometry;
  const pos = g.getAttribute("position"), uv = nativeUV(g);
  const total = g.index ? g.index.count : pos.count;
  const vertex = (i: number) => (g.index ? g.index.getX(i) : i);
  for (const { start, count } of g.groups.length ? g.groups : [{ start: 0, count: total }]) {
    const n = Math.min(count, total - start);
    if (n <= 0) continue;
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity, du = 0, dv = 0;
    for (let t = start; t < start + n; t += 3) {
      const ids = [vertex(t), vertex(t + 1), vertex(t + 2)] as const;
      ids.forEach((id, k) => {
        P[k]!.fromBufferAttribute(pos, id).applyMatrix4(mesh.matrixWorld);
        u0 = Math.min(u0, uv[id * 2]!); u1 = Math.max(u1, uv[id * 2]!);
        v0 = Math.min(v0, uv[id * 2 + 1]!); v1 = Math.max(v1, uv[id * 2 + 1]!);
      });
      const a1 = uv[ids[1] * 2]! - uv[ids[0] * 2]!, b1 = uv[ids[1] * 2 + 1]! - uv[ids[0] * 2 + 1]!;
      const a2 = uv[ids[2] * 2]! - uv[ids[0] * 2]!, b2 = uv[ids[2] * 2 + 1]! - uv[ids[0] * 2 + 1]!;
      const det = a1 * b2 - a2 * b1;
      if (Math.abs(det) < 1e-9) continue;
      const e1 = P[1].sub(P[0]), e2 = P[2].sub(P[0]);
      du = Math.max(du, Math.hypot(b2 * e1.x - b1 * e2.x, b2 * e1.y - b1 * e2.y, b2 * e1.z - b1 * e2.z) / Math.abs(det));
      dv = Math.max(dv, Math.hypot(a1 * e2.x - a2 * e1.x, a1 * e2.y - a2 * e1.y, a1 * e2.z - a2 * e1.z) / Math.abs(det));
    }
    if (!(u1 > u0) || !(v1 > v0)) continue;
    const texels = (metres: number) => Math.min(400, Math.max(2, Math.ceil(metres * DENSITY[name] - 0.01) + 1));
    out.push({ mesh, start, count: n, w: texels(du * (u1 - u0)), h: texels(dv * (v1 - v0)), x: 0, y: 0, u0, v0, du: u1 - u0, dv: v1 - v0 });
  }
}

/** The geometry's original UVs, kept because `metricUVs` overwrites them. */
function nativeUV(g: THREE.BufferGeometry): Float32Array {
  g.userData["nativeUV"] ??= Float32Array.from(g.getAttribute("uv").array);
  return g.userData["nativeUV"] as Float32Array;
}

/** Writes the atlas coordinates as `uv1`, from texel centre to texel centre so faces never bleed. */
export function writeAtlasUVs({ charts, width, height }: Unwrap): void {
  const seen = new Set<THREE.BufferGeometry>();
  for (const c of charts) {
    const g = c.mesh.geometry;
    const native = nativeUV(g);
    if (!seen.has(g)) {
      g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(native.length), 2));
      seen.add(g);
    }
    const uv1 = g.getAttribute("uv1");
    for (let i = c.start; i < c.start + c.count; i++) {
      const v = g.index ? g.index.getX(i) : i;
      uv1.setXY(v, (c.x + 0.5 + ((native[v * 2]! - c.u0) / c.du) * (c.w - 1)) / width, (c.y + 0.5 + ((native[v * 2 + 1]! - c.v0) / c.dv) * (c.h - 1)) / height);
    }
  }
}

function placeholder(r: number, g: number, b: number, colorSpace: THREE.ColorSpace): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(canvas);
  t.channel = 1;
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}

const loaded = new Map<Zone, { light: THREE.Texture; ao: THREE.Texture }>();
function textures(name: Zone, baked: Baked) {
  let entry = loaded.get(name);
  if (!entry) {
    // Until the images arrive: the zone's mean light and no occlusion.
    const [r, g, b] = new THREE.Color(...(baked.fill.map((v) => Math.min(1, v / baked.range)) as [number, number, number])).convertLinearToSRGB().toArray().map((v) => Math.round(v * 255)) as [number, number, number];
    entry = { light: placeholder(r, g, b, THREE.SRGBColorSpace), ao: placeholder(255, 255, 255, THREE.NoColorSpace) };
    for (const [key, texture] of Object.entries(entry)) {
      const image = new Image();
      const src = `/lightmaps/${name}-${key}.webp?v=${baked.signature}`;
      THREE.DefaultLoadingManager.itemStart(src);
      image.onerror = () => THREE.DefaultLoadingManager.itemEnd(src);
      image.onload = () => {
        texture.dispose();
        texture.image = image;
        texture.needsUpdate = true;
        THREE.DefaultLoadingManager.itemEnd(src);
      };
      image.src = src;
    }
    loaded.set(name, entry);
  }
  return entry;
}

const FILL_DATA = new Float32Array([0, 0, 0, 1]);
/**
 * One-texel light map for everything that moves (guests, doors, bottles): the mean lamp light of
 * the zone being shown. Without it they would look darker than the baked room around them.
 */
export const FILL = new THREE.DataTexture(FILL_DATA, 1, 1, THREE.RGBAFormat, THREE.FloatType);
FILL.needsUpdate = true;

/** Sets the light that moving things receive; `null` outside baked zones. */
export function setFill(room: Room | "lobby" | null): void {
  const name = room && zoneName(room);
  const rgb = (name && active.has(name) && BAKED[name]?.fill) || [0, 0, 0];
  if (rgb.every((v, i) => FILL_DATA[i] === Math.fround(v))) return;
  FILL_DATA.set(rgb);
  FILL.needsUpdate = true;
}
/** Zones currently showing their bake (rather than live lamps). */
const active = new Set<Zone>();

/** True on `/bake.html`, and with `?nolightmap` for comparing against the live lamps. */
const OFF = typeof location !== "undefined" && (location.pathname.startsWith("/bake") || new URLSearchParams(location.search).has("nolightmap"));

/** Gives a zone its baked light and turns its lamps off. Leaves everything untouched if the bake is stale. */
export function applyLightmap(root: THREE.Object3D): void {
  const name = root.userData["zone"] as Zone;
  const baked = BAKED[name];
  active.delete(name);
  if (OFF || !baked) return;
  const unwrap = unwrapZone(root, name);
  if (unwrap.signature !== baked.signature) {
    if (import.meta.env.DEV) console.info(`Lightmap "${name}" is out of date; using live lamps. Re-bake at /bake.html?zone=${name}${REALISTIC ? "" : "&classic"}`);
    return;
  }
  writeAtlasUVs(unwrap);
  const { light, ao } = textures(name, baked);
  for (const { mesh } of unwrap.charts) {
    const m = mesh.material;
    m.lightMap = light;
    m.lightMapIntensity = baked.range;
    m.aoMap = ao;
    m.needsUpdate = true;
  }
  for (const { material: m } of unwrap.loose) {
    m.lightMap = FILL;
    m.lightMapIntensity = 1;
    m.needsUpdate = true;
  }
  for (const lamp of [...unwrap.lamps, ...unwrap.panels]) lamp.visible = false;
  active.add(name);
}
