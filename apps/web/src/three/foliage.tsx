import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Foliage from alpha-cutout cards: each quad carries a cluster of leaves whose outline is cut by
 * the texture's alpha channel (`alphaTest`), so plants look leafy at a few triangles per cluster.
 */
type CardKind = "leaves" | "lavender" | "ovate";

const cards = new Map<CardKind, THREE.Texture>();

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, width: number, angle: number, light: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(-width, 0, width, 0);
  const c = (k: number) => `rgb(${Math.round(214 * k)},${Math.round(232 * k)},${Math.round(196 * k)})`;
  g.addColorStop(0, c(light * 0.86));
  g.addColorStop(0.49, c(light));
  g.addColorStop(0.51, c(light * 0.74));
  g.addColorStop(1, c(light * 0.92));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-width, -len * 0.3, -width * 0.8, -len * 0.75, 0, -len);
  ctx.bezierCurveTo(width * 0.8, -len * 0.75, width, -len * 0.3, 0, 0);
  ctx.fill();
  ctx.restore();
}

function draw(kind: CardKind, ctx: CanvasRenderingContext2D, s: number) {
  const r = seeded(kind === "leaves" ? 5 : 9);
  if (kind === "ovate") {
    // Overlapping oval leaves with midrib and side veins, darker towards the back.
    for (let i = 0; i < 15; i++) {
      const depth = i / 14, a = i * 2.39996 + r() * 0.8, d = s * (0.3 - depth * 0.24);
      const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
      const len = s * (0.2 + r() * 0.08), w = len * (0.36 + r() * 0.1), k = 0.42 + depth * 0.5 + r() * 0.16;
      const tint = (m: number) => `rgb(${Math.round(196 * k * m + r() * 14)},${Math.round(218 * k * m)},${Math.round(150 * k * m)})`;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2 + (r() - 0.5) * 1.1);
      ctx.shadowColor = "rgba(10,22,8,0.75)";
      ctx.shadowBlur = s * 0.018;
      const g = ctx.createLinearGradient(-w, 0, w, 0);
      g.addColorStop(0, tint(0.72));
      g.addColorStop(0.47, tint(1.02));
      g.addColorStop(0.53, tint(0.8));
      g.addColorStop(1, tint(1.08));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, len * 0.55);
      ctx.bezierCurveTo(-w * 1.25, len * 0.35, -w * 0.85, -len * 0.45, 0, -len);
      ctx.bezierCurveTo(w * 0.85, -len * 0.45, w * 1.25, len * 0.35, 0, len * 0.55);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(232,240,196,${0.35 * k + 0.1})`;
      ctx.lineWidth = s * 0.004;
      ctx.beginPath();
      ctx.moveTo(0, len * 0.5);
      ctx.lineTo(0, -len * 0.9);
      for (let n = -2; n < 3; n++) for (const side of [-1, 1]) {
        ctx.moveTo(0, n * len * 0.2 + len * 0.1);
        ctx.lineTo(side * w * 0.6, n * len * 0.2 - len * 0.1);
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === "leaves") {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.5;
      const start = s * 0.05;
      leaf(ctx, s / 2 + Math.sin(a) * start, s / 2 - Math.cos(a) * start, s * (0.3 + r() * 0.13), s * 0.1, a, 0.72 + r() * 0.35);
    }
  } else {
    for (let k = 0; k < 3; k++) {
      const x = s * (0.24 + k * 0.26), top = s * (0.08 + r() * 0.16);
      ctx.strokeStyle = "rgb(150,170,130)";
      ctx.lineWidth = s * 0.018;
      ctx.beginPath();
      ctx.moveTo(s / 2, s);
      ctx.quadraticCurveTo(x, s * 0.7, x, top);
      ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const w = s * (0.022 + 0.034 * Math.sin(((i + 1) / 10) * Math.PI));
        const l = 200 + r() * 55;
        ctx.fillStyle = `rgb(${l},${l},${l})`;
        ctx.beginPath();
        ctx.ellipse(x + (r() - 0.5) * w * 0.8, top + i * s * 0.046, w, s * 0.032, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function cardTexture(kind: CardKind = "leaves"): THREE.Texture {
  const cached = cards.get(kind);
  if (cached) return cached;
  const s = kind === "ovate" ? 512 : 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  draw(kind, ctx, s);
  const src = ctx.getImageData(0, 0, s, s).data;
  const data = new Uint8Array(src.length);
  // Transparent texels keep a leaf colour, otherwise filtering draws a dark fringe on every edge.
  const fill = kind === "leaves" ? [170, 186, 156] : kind === "ovate" ? [96, 112, 74] : [215, 215, 215];
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const from = (y * s + x) * 4, to = ((s - 1 - y) * s + x) * 4;
      const a = src[from + 3]!;
      for (let c = 0; c < 3; c++) data[to + c] = a > 40 ? src[from + c]! : fill[c]!;
      data[to + 3] = a;
    }
  }
  const t = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  cards.set(kind, t);
  return t;
}

/** Quads scattered over an ellipsoid (or a wall). Both sides are drawn and lit as if they were a soft round bush. */
function scatter(radius: readonly [number, number, number], count: number, size: number, seed: number, shape: "bush" | "upright" | "hedge"): THREE.BufferGeometry {
  const r = seeded(seed);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const c = new THREE.Vector3(), out = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 1.75;
    const a = i * 2.39996 + r();
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    out.set(Math.cos(a) * ring, y, Math.sin(a) * ring);
    c.set(out.x * radius[0], out.y * radius[1], out.z * radius[2]);
    if (shape === "hedge") {
      // A flat green wall: spread evenly over the rectangle, facing out.
      c.set((((i * 0.618034) % 1) * 2 - 1) * radius[0], (((i + 0.5) / count) * 2 - 1) * radius[1], r() * radius[2]);
      out.set((r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 1).normalize();
    }
    if (shape === "upright") q.setFromEuler(e.set((r() - 0.5) * 0.3, a, (r() - 0.5) * 0.3));
    else q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out).multiply(new THREE.Quaternion().setFromEuler(e.set((r() - 0.5) * 1.3, (r() - 0.5) * 1.3, r() * 6.28)));
    const s = size * (0.8 + r() * 0.45);
    m.compose(c, q, v.set(s, s, s).clone());
    const base = pos.length / 3;
    for (const [x, yy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      v.set(x, yy, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      nor.push(out.x, out.y * 0.8 + 0.35, out.z);
      uv.push(x + 0.5, yy + 0.5);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.normalizeNormals();
  return g;
}

/** A leafy clump. Meshes of the same colour merge in StaticBatch, so a floor of plants stays cheap. */
export function Leaves({ radius, count = 18, size = 0.3, seed = 1, color, position, kind = "leaves", hedge = false }: {
  radius: readonly [number, number, number];
  count?: number;
  size?: number;
  seed?: number;
  color: string;
  position?: [number, number, number];
  kind?: CardKind;
  /** Covers the rectangle ±radius[0] × ±radius[1] instead of forming a round bush. */
  hedge?: boolean;
}) {
  const [rx, ry, rz] = radius;
  const geometry = useMemo(() => scatter([rx, ry, rz], count, size, seed, hedge ? "hedge" : kind === "lavender" ? "upright" : "bush"), [rx, ry, rz, count, size, seed, kind, hedge]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh position={position} geometry={geometry}>
      <meshStandardMaterial map={cardTexture(kind)} color={color} alphaTest={0.42} roughness={0.85} userData={{ surface: "card" }} />
    </mesh>
  );
}
