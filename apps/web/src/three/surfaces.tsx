import * as THREE from "three";
import { REALISTIC } from "./realistic";

/**
 * Procedural surface detail: tileable colour + normal maps generated once on the client, so the
 * factory gets real material texture without downloading image files.
 *
 * The colour maps are near-white "detail" maps that are multiplied with the material colour, so a
 * part keeps the colour it was designed with. UVs come from `metricUVs` (StaticBatch applies it),
 * which makes one texture repeat cover the same number of metres on every part.
 */
type ProceduralKind = "wood" | "steel" | "cardboard" | "concrete" | "sheet" | "epoxy" | "plaster" | "stone";
/** Photographic surfaces of the realistic look (`tools/surfaces.mjs`), loaded on first use. */
type PhotoKind = `photo-${"walnut" | "plaster" | "leather" | "marble" | "concrete" | "cement" | "sheet" | "epoxy" | "deck" | "grass" | "soil" | "maple"}`;
export type SurfaceKind = ProceduralKind | PhotoKind;
const PHOTOS: Record<PhotoKind, { file: string; metres: number; grain?: boolean; relief: boolean; repeat?: [number, number] }> = {
  "photo-walnut": { file: "walnut", metres: 1.1, grain: true, relief: true },
  "photo-plaster": { file: "plaster", metres: 4.4, relief: true },
  // Upholstery is round: it keeps its own UVs, repeated.
  "photo-leather": { file: "leather", metres: 0, relief: true, repeat: [5, 2] },
  "photo-marble": { file: "marble-white", metres: 2.4, relief: false },
  "photo-concrete": { file: "concrete", metres: 4, relief: true },
  "photo-cement": { file: "cement", metres: 3, relief: true },
  "photo-sheet": { file: "sheet", metres: 2, relief: true },
  "photo-epoxy": { file: "epoxy", metres: 3.4, relief: true },
  "photo-deck": { file: "deck", metres: 2.2, grain: true, relief: true },
  "photo-grass": { file: "grass", metres: 1.6, relief: true },
  "photo-soil": { file: "soil", metres: 1.2, relief: true },
  "photo-maple": { file: "maple", metres: 1.2, grain: true, relief: true },
};
/** In the realistic look, parts drawn with a generated surface get its photographed counterpart. */
const REAL: Partial<Record<SurfaceKind, PhotoKind>> = { wood: "photo-walnut", concrete: "photo-concrete", sheet: "photo-sheet", epoxy: "photo-epoxy", plaster: "photo-plaster", stone: "photo-cement" };
const isPhoto = (kind: SurfaceKind): kind is PhotoKind => kind in PHOTOS;

/** An image from public/surfaces, repeating. */
export function photoTexture(file: string, colour: boolean, repeat: readonly [number, number] = [1, 1]): THREE.Texture {
  return once(`photo:${file}:${repeat}`, () => {
    const t = new THREE.TextureLoader().load(`/surfaces/${file}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

type Field = (u: number, v: number) => number;
interface Recipe {
  /** Metres covered by one repeat; 0 keeps the geometry's own 0..1 UVs per face. */
  metres: number;
  /** The pattern has a direction (along u) that should follow the longest side of a part. */
  grain?: boolean;
  /** Height in 0..1; slopes become the normal map. */
  height: Field;
  /** Brightness multiplier around 1. */
  shade: Field;
  relief: number;
}

const SIZE = 256;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Value noise that repeats every 1 in u and v (`fx` × `fy` cells). */
function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx, y = v * fy;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = smooth(x - x0), ty = smooth(y - y0);
  const at = (i: number, j: number) => hash(wrap(i, fx), wrap(j, fy), seed);
  return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
}
function fbm(u: number, v: number, fx: number, fy: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u, v, fx << i, fy << i, seed + i);
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}
/** 1 on a line of half-width `w` around `at` (repeating), fading to 0. */
const line = (x: number, at: number, w: number) => {
  const d = Math.abs(wrap(x - at + 0.5, 1) - 0.5);
  return Math.max(0, 1 - d / w);
};

const RECIPES: Record<ProceduralKind, Recipe> = {
  wood: {
    metres: 1.2,
    grain: true,
    relief: 0.7,
    height: (u, v) => {
      const rings = Math.sin((v * 9 + fbm(u, v, 2, 5, 11) * 2.4) * Math.PI * 2) * 0.5 + 0.5;
      return rings * 0.45 + fbm(u, v, 4, 64, 12, 3) * 0.55;
    },
    shade: (u, v) => {
      const rings = Math.sin((v * 9 + fbm(u, v, 2, 5, 11) * 2.4) * Math.PI * 2) * 0.5 + 0.5;
      return 0.91 + rings * 0.07 + (fbm(u, v, 4, 64, 12, 3) - 0.5) * 0.2;
    },
  },
  steel: {
    metres: 1.6,
    grain: true,
    relief: 0.16,
    height: (u, v) => fbm(u, v, 3, 128, 21, 2) * 0.8 + noise(u, v, 6, 6, 22) * 0.2,
    shade: (u, v) => 0.98 + (fbm(u, v, 3, 128, 21, 2) - 0.5) * 0.07 + (fbm(u, v, 4, 4, 23, 2) - 0.5) * 0.04,
  },
  cardboard: {
    metres: 0,
    relief: 0.9,
    // Fluted board with the closing seam under a strip of packing tape.
    height: (u, v) => 0.5 + Math.sin(u * Math.PI * 2 * 42) * 0.06 + fbm(u, v, 8, 8, 31, 3) * 0.12 + (line(v, 0.5, 0.075) > 0 ? 0.16 : 0) - line(v, 0.5, 0.008) * 0.3,
    shade: (u, v) => {
      const tape = line(v, 0.5, 0.075) > 0 ? 0.1 : 0;
      const edge = Math.min(u, 1 - u, v, 1 - v);
      return 0.9 + tape + (fbm(u, v, 8, 8, 31, 3) - 0.5) * 0.16 - Math.max(0, 0.035 - edge) * 5;
    },
  },
  concrete: {
    metres: 4,
    relief: 1.1,
    height: (u, v) => fbm(u, v, 24, 24, 41, 3) * 0.55 + (1 - line(u, 0, 0.006)) * (1 - line(v, 0, 0.006)) * 0.45,
    shade: (u, v) => 0.95 + (fbm(u, v, 3, 3, 42, 5) - 0.5) * 0.36 - Math.max(line(u, 0, 0.005), line(v, 0, 0.005)) * 0.25,
  },
  sheet: {
    // Ribbed wall cladding of an industrial shed.
    metres: 1.2,
    relief: 2.6,
    height: (u) => {
      const x = wrap(u * 4, 1);
      return x < 0.16 ? smooth(x / 0.16) : x < 0.42 ? 1 : x < 0.58 ? 1 - smooth((x - 0.42) / 0.16) : 0;
    },
    shade: (u, v) => {
      const x = wrap(u * 4, 1);
      return 0.97 - (x > 0.6 || x < 0.02 ? 0.09 : 0) + (fbm(u, v, 4, 3, 52, 3) - 0.5) * 0.1;
    },
  },
  epoxy: {
    metres: 3,
    relief: 0.12,
    height: (u, v) => fbm(u, v, 20, 20, 61, 2),
    shade: (u, v) => 0.985 + (fbm(u, v, 5, 5, 62, 3) - 0.5) * 0.03 + (hash(Math.floor(u * SIZE), Math.floor(v * SIZE), 63) > 0.985 ? 0.05 : 0),
  },
  plaster: {
    metres: 2.4,
    relief: 0.12,
    height: (u, v) => fbm(u, v, 32, 32, 71, 3),
    shade: (u, v) => 0.985 + (fbm(u, v, 4, 4, 72, 3) - 0.5) * 0.04,
  },
  stone: {
    metres: 1.6,
    relief: 0.9,
    height: (u, v) => fbm(u, v, 16, 16, 81, 4),
    shade: (u, v) => 0.96 + (fbm(u, v, 12, 12, 82, 4) - 0.5) * 0.26,
  },
};

function pixels(fill: (u: number, v: number, out: Uint8ClampedArray, i: number) => void, size = SIZE): Uint8ClampedArray<ArrayBuffer> {
  const data = new Uint8ClampedArray(new ArrayBuffer(size * size * 4));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) fill((x + 0.5) / size, (y + 0.5) / size, data, (y * size + x) * 4);
  return data;
}

function toTexture(data: Uint8ClampedArray<ArrayBuffer>, size: number, colour: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(data.buffer), size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Tangent-space normal map from a tileable height field. */
export function normalFromHeight(height: Field, relief: number, size = SIZE): THREE.DataTexture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size);
  const data = new Uint8ClampedArray(new ArrayBuffer(size * size * 4));
  const at = (x: number, y: number) => h[wrap(y, size) * size + wrap(x, size)]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * relief * 2;
      const ny = (at(x, y - 1) - at(x, y + 1)) * relief * 2;
      const l = 1 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      data[i] = (nx * l * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * l * 0.5 + 0.5) * 255;
      data[i + 2] = (l * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  return toTexture(data, size, false);
}

interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap?: THREE.Texture;
}
const cache = new Map<string, unknown>();
function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

/** Shipping carton: kraft paper, a strip of tape, a paper label and handling marks. One image per face. */
function cartonMap(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d")!;
  const base = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x / 512, v = y / 512, edge = Math.min(u, 1 - u, v, 1 - v);
      const l = 218 + (fbm(u, v, 5, 5, 33, 4) - 0.5) * 44 + (hash(x, y, 34) - 0.5) * 12 + (x % 9 < 2 ? -4 : 0) - Math.max(0, 0.02 - edge) * 2200;
      const i = (y * 512 + x) * 4;
      base.data[i] = l;
      base.data[i + 1] = l * 0.985;
      base.data[i + 2] = l * 0.96;
      base.data[i + 3] = 255;
    }
  }
  ctx.putImageData(base, 0, 0);
  ctx.fillStyle = "rgba(196,170,128,0.5)";
  ctx.fillRect(0, 236, 512, 40);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, 240, 512, 5);
  // label with a barcode
  ctx.fillStyle = "#f4f3ee";
  ctx.fillRect(48, 56, 150, 96);
  ctx.fillStyle = "#33312e";
  for (let i = 0, x = 60; x < 186; i++) {
    const w = 1 + Math.floor(hash(i, 5, 6) * 4);
    ctx.fillRect(x, 104, w, 34);
    x += w + 1 + Math.floor(hash(i, 6, 6) * 4);
  }
  for (let i = 0; i < 3; i++) ctx.fillRect(60, 68 + i * 10, 40 + hash(i, 7, 6) * 70, 4);
  // this way up
  ctx.strokeStyle = ctx.fillStyle = "rgba(62,46,30,0.72)";
  ctx.lineWidth = 7;
  for (const x of [372, 424]) {
    ctx.beginPath();
    ctx.moveTo(x, 452);
    ctx.lineTo(x, 392);
    ctx.moveTo(x - 17, 410);
    ctx.lineTo(x, 390);
    ctx.lineTo(x + 17, 410);
    ctx.stroke();
  }
  ctx.fillRect(348, 462, 100, 7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Shared for the page's lifetime: every floor reuses the same few textures. */
export function surfaceMaps(kind: ProceduralKind): SurfaceMaps {
  return once(kind, () => {
    const r = RECIPES[kind];
    return {
      map: REALISTIC && kind === "cardboard" ? cartonMap() : toTexture(
        pixels((u, v, out, i) => {
          out[i] = out[i + 1] = out[i + 2] = Math.min(1, r.shade(u, v)) * 255;
          out[i + 3] = 255;
        }),
        SIZE,
        true,
      ),
      normalMap: normalFromHeight(r.height, r.relief),
    };
  });
}

/** A standard material with procedural colour and relief; use it where a `<meshStandardMaterial>` would go. */
export function Surface({ kind: asked, color, roughness = 0.8, metalness = 0, relief = 1 }: { kind: SurfaceKind; color: string; roughness?: number; metalness?: number; relief?: number }) {
  const kind = (REALISTIC && REAL[asked]) || asked;
  if (isPhoto(kind)) {
    const { file, relief: bumpy, repeat } = PHOTOS[kind];
    return <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} map={photoTexture(file, true, repeat)} normalMap={bumpy ? photoTexture(`${file}-n`, false, repeat) : null} normalScale={[relief, relief]} roughnessMap={bumpy ? photoTexture(`${file}-r`, false, repeat) : null} userData={{ surface: kind }} />;
  }
  const maps = surfaceMaps(kind);
  // Real metal needs something to mirror; only the realistic look has an environment map.
  if (REALISTIC && kind === "steel") [metalness, roughness, relief] = [0.92, Math.min(roughness, 0.32), relief * 0.3];
  return <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} map={maps.map} normalMap={maps.normalMap} normalScale={[relief, relief]} userData={{ surface: kind }} />;
}

const p = new THREE.Vector3();
const n = new THREE.Vector3();

/** Rewrites a part's UVs in metres so texture detail has the same size on a crate and on a wall. */
export function metricUVs(geometry: THREE.BufferGeometry, scale: THREE.Vector3, kind: SurfaceKind, seed: number): void {
  const { metres, grain } = isPhoto(kind) ? PHOTOS[kind] : RECIPES[kind];
  if (geometry.userData["metric"] || metres === 0) return;
  geometry.userData["metric"] = true;
  const uv = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const pos = geometry.getAttribute("position");
  const nor = geometry.getAttribute("normal");
  if (!uv || !nor) return;
  // The light map unwrap needs the original layout, whichever of the two runs first.
  geometry.userData["nativeUV"] ??= Float32Array.from(uv.array);
  // Seeded offset: neighbouring planks and boxes don't show the same knot.
  const ou = hash(seed, 1, 5), ov = hash(seed, 2, 5);
  if (geometry instanceof THREE.CylinderGeometry) {
    const { radiusTop, radiusBottom, height } = geometry.parameters;
    const r = (radiusTop + radiusBottom) / 2;
    const side = geometry.groups[0]?.count ?? Infinity;
    const index = geometry.index!;
    const sideVertices = new Set<number>();
    for (let i = 0; i < Math.min(side, index.count); i++) sideVertices.add(index.getX(i));
    // Whole repeats around the circumference, or the seam shows.
    const around = Math.max(1, Math.round((2 * Math.PI * r * scale.x) / metres));
    for (let i = 0; i < uv.count; i++) {
      if (sideVertices.has(i)) uv.setXY(i, uv.getX(i) * around + ou, (uv.getY(i) * height * scale.y) / metres + ov);
      else uv.setXY(i, (uv.getX(i) * 2 * r * scale.x) / metres, (uv.getY(i) * 2 * r * scale.z) / metres);
    }
  } else {
    geometry.computeBoundingBox();
    const s = geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(scale);
    for (let i = 0; i < uv.count; i++) {
      p.fromBufferAttribute(pos, i).multiply(scale);
      n.fromBufferAttribute(nor, i);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      let a: number, b: number, la: number, lb: number;
      if (ax >= ay && ax >= az) [a, b, la, lb] = [p.z, p.y, s.z, s.y];
      else if (ay >= az) [a, b, la, lb] = [p.x, p.z, s.x, s.z];
      else [a, b, la, lb] = [p.x, p.y, s.x, s.y];
      if (grain && lb > la) [a, b] = [b, a];
      uv.setXY(i, a / metres + ou, b / metres + ov);
    }
  }
  uv.needsUpdate = true;
}

/** Bevelled joints for the 2 × 2 tile textures drawn by `makeTileTexture`. */
export function tileNormalMap(repeatX: number, repeatY: number): THREE.Texture {
  return once(`tile:${repeatX}:${repeatY}`, () => {
    const base = once("tile", () => normalFromHeight((u, v) => 1 - Math.max(line(u * 2, 0, 0.014), line(v * 2, 0, 0.014)) + fbm(u, v, 6, 6, 91, 2) * 0.04, 0.8));
    const t = base.clone();
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
    return t;
  });
}

const DECK_BOARDS = 8;
/** Rooftop decking: warm boards with grain, staggered butt joints and recessed gaps. */
export function deckMaps(repeatX: number, repeatY: number): SurfaceMaps {
  return once("deck", () => {
    const board = (v: number) => Math.floor(v * DECK_BOARDS) % DECK_BOARDS;
    const gap = (u: number, v: number) => Math.max(line(v * DECK_BOARDS, 0, 0.05), line(u, hash(board(v), 7, 3), 0.004));
    const grain = (u: number, v: number) => fbm(wrap(u + hash(board(v), 3, 3), 1), v, 3, 96, 95, 3);
    const size = 512;
    const A = new THREE.Color("#b88a63").convertLinearToSRGB(), B = new THREE.Color("#a87b56").convertLinearToSRGB();
    const map = toTexture(
      pixels((u, v, out, i) => {
        const b = board(v), k = hash(b, 9, 4);
        const l = (0.86 + grain(u, v) * 0.3) * (1 - Math.min(1, gap(u, v)) * 0.5);
        out[i] = (A.r * k + B.r * (1 - k)) * l * 255;
        out[i + 1] = (A.g * k + B.g * (1 - k)) * l * 255;
        out[i + 2] = (A.b * k + B.b * (1 - k)) * l * 255;
        out[i + 3] = 255;
      }, size),
      size,
      true,
    );
    const normalMap = normalFromHeight((u, v) => (1 - Math.min(1, gap(u, v))) * 0.7 + grain(u, v) * 0.3, 1.6, size);
    map.repeat.set(repeatX, repeatY);
    normalMap.repeat.set(repeatX, repeatY);
    return { map, normalMap };
  });
}

/** Ripples for the fountain basin. */
export function waterNormals(): THREE.Texture {
  return once("water", () => normalFromHeight((u, v) => fbm(u, v, 5, 5, 97, 4), 5));
}
