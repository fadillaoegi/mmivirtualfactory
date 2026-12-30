/**
 * Development tool, not part of the build: ray traces the lamps of one zone into its light map.
 * Open `/bake.html?zone=annex|lab|plant` (realistic look, which also has `lobby`; add `&classic` for the light look) on the dev server; it saves the images and reports here.
 * See docs/RENDERING.md.
 */
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { unwrapZone, writeAtlasUVs, zoneName, type Zone } from "./three/lightmap";
import { REALISTIC } from "./three/realistic";
import { Environment } from "./three/WorldScene";

const LAMP_RADIUS = 0.14;
const LAMP_SAMPLES = 6;
/** Rays per glowing panel. */
const PANEL_SAMPLES = 8;
const GATHER_SAMPLES = REALISTIC ? 48 : 72;
/** Reach of the ambient occlusion, metres. */
const AO_REACH = 1.7;
const BIAS = 0.012;

function param(): Zone {
  const name = new URLSearchParams(location.search).get("zone");
  return name === "lobby" ? name : zoneName(name === "lab" || name === "plant" ? name : "annex");
}
const ZONE = param();
const FLOOR = { annex: 1, lab: 2, plant: 3, "annex-real": 1, "lab-real": 2, "plant-real": 3, lobby: 1 } as const;

function radicalInverse(i: number): number {
  let r = 0, f = 0.5;
  for (let n = i; n > 0; n >>= 1, f *= 0.5) if (n & 1) r += f;
  return r;
}

async function bake(scene: THREE.Scene, log: (s: string) => void): Promise<void> {
  let root: THREE.Object3D | undefined;
  scene.traverse((o) => {
    if (o.userData["zone"] === ZONE) root = o;
  });
  if (!root) throw new Error(`zone ${ZONE} is not in the scene`);
  const unwrap = unwrapZone(root, ZONE);
  writeAtlasUVs(unwrap);
  const { charts, width, height, signature } = unwrap;
  log(`${charts.length} faces, ${width}×${height} atlas, ${unwrap.lamps.length} lamps, ${unwrap.panels.length} panels`);

  // ---- occluders: every opaque static surface as one world-space triangle soup
  const pos: number[] = [], uv: number[] = [], albedo: number[] = [];
  const v = new THREE.Vector3();
  const add = (mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, lit: boolean) => {
    const g = mesh.geometry, p = g.getAttribute("position"), t = lit ? g.getAttribute("uv1") : null;
    const n = g.index ? g.index.count : p.count;
    const c = mesh.material.color;
    for (let i = 0; i < n; i++) {
      const id = g.index ? g.index.getX(i) : i;
      v.fromBufferAttribute(p, id).applyMatrix4(mesh.matrixWorld);
      pos.push(v.x, v.y, v.z);
      uv.push(t ? t.getX(id) : -1, t ? t.getY(id) : -1);
      if (i % 3 === 0) albedo.push(c.r, c.g, c.b);
    }
  };
  for (const mesh of new Set(charts.map((c) => c.mesh))) add(mesh, true);
  // Closed doors block light even though they move; bottles and foliage are left out.
  for (const mesh of unwrap.loose) {
    if (mesh.material.transparent || mesh.material.alphaTest > 0 || mesh instanceof THREE.InstancedMesh) continue;
    mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox!.getSize(v).y > 2) add(mesh, false);
  }
  const soup = new THREE.BufferGeometry();
  soup.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  soup.setIndex([...Array(pos.length / 3).keys()]);
  const bvh = new MeshBVH(soup);
  // Building the tree reorders the index buffer; vertices keep their place.
  const triangle = (face: number) => soup.index!.getX(face * 3) / 3;
  const triUV = new Float32Array(uv), triAlbedo = new Float32Array(albedo);

  // ---- which point of the room does each texel show?
  const N = width * height;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), used = new Uint8Array(N);
  const a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const c of charts) {
    const g = c.mesh.geometry, p = g.getAttribute("position"), nor = g.getAttribute("normal"), t = g.getAttribute("uv1");
    const nm = new THREE.Matrix3().getNormalMatrix(c.mesh.matrixWorld);
    for (let i = c.start; i < c.start + c.count; i += 3) {
      const ids = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k));
      const x = ids.map((id) => t.getX(id) * width - 0.5), y = ids.map((id) => t.getY(id) * height - 0.5);
      const det = (y[1]! - y[2]!) * (x[0]! - x[2]!) + (x[2]! - x[1]!) * (y[0]! - y[2]!);
      if (Math.abs(det) < 1e-9) continue;
      ids.forEach((id, k) => {
        a[k]!.fromBufferAttribute(p, id).applyMatrix4(c.mesh.matrixWorld);
        n[k]!.fromBufferAttribute(nor, id).applyMatrix3(nm).normalize();
      });
      for (let py = Math.max(0, Math.floor(Math.min(...y))); py <= Math.ceil(Math.max(...y)); py++) {
        for (let px = Math.max(0, Math.floor(Math.min(...x))); px <= Math.ceil(Math.max(...x)); px++) {
          const b0 = ((y[1]! - y[2]!) * (px - x[2]!) + (x[2]! - x[1]!) * (py - y[2]!)) / det;
          const b1 = ((y[2]! - y[0]!) * (px - x[2]!) + (x[0]! - x[2]!) * (py - y[2]!)) / det;
          const b2 = 1 - b0 - b1;
          if (b0 < -0.01 || b1 < -0.01 || b2 < -0.01) continue;
          const o = py * width + px;
          for (let k = 0; k < 3; k++) {
            P[o * 3 + k] = a[0]!.getComponent(k) * b0 + a[1]!.getComponent(k) * b1 + a[2]!.getComponent(k) * b2;
            Q[o * 3 + k] = n[0]!.getComponent(k) * b0 + n[1]!.getComponent(k) * b1 + n[2]!.getComponent(k) * b2;
          }
          used[o] = 1;
        }
      }
    }
  }
  const texels = [...used.keys()].filter((i) => used[i]);
  log(`${texels.length} texels to light`);

  const ray = new THREE.Ray();
  const normal = new THREE.Vector3(), origin = new THREE.Vector3();
  const lamps = unwrap.lamps.map((l) => ({ at: l.getWorldPosition(new THREE.Vector3()), color: l.color.clone().multiplyScalar(l.intensity), distance: l.distance, decay: l.decay }));
  const panels = unwrap.panels.map((l) => {
    const e = l.matrixWorld.elements, axis = (c: number) => new THREE.Vector3().fromArray(e, c * 4).normalize();
    return { at: l.getWorldPosition(new THREE.Vector3()), x: axis(0).multiplyScalar(l.width), y: axis(1).multiplyScalar(l.height), facing: axis(2).negate(), area: l.width * l.height, color: l.color.clone().multiplyScalar(l.intensity) };
  });
  const breathe = async (from: number, label: string) => {
    log(`${label} ${Math.round((from / texels.length) * 100)}%`);
    await new Promise((r) => setTimeout(r));
  };

  // ---- pass 1: lamps, with soft shadows (same falloff as three.js point lights)
  const direct = new Float32Array(N * 3);
  for (let i = 0; i < texels.length; i++) {
    if (i % 20000 === 0) await breathe(i, "lamps");
    const o = texels[i]!;
    normal.fromArray(Q, o * 3).normalize();
    origin.fromArray(P, o * 3).addScaledVector(normal, BIAS);
    for (const l of lamps) {
      if (origin.distanceTo(l.at) > l.distance) continue;
      let seen = 0;
      for (let s = 0; s < LAMP_SAMPLES; s++) {
        const z = 1 - (2 * (s + 0.5)) / LAMP_SAMPLES, phi = s * 2.39996 + (o % 17), r = Math.sqrt(1 - z * z);
        v.set(Math.cos(phi) * r, z, Math.sin(phi) * r).multiplyScalar(LAMP_RADIUS).add(l.at).sub(origin);
        const d = v.length();
        ray.origin.copy(origin);
        ray.direction.copy(v).divideScalar(d);
        const cos = ray.direction.dot(normal);
        if (cos <= 0) continue;
        const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, d);
        if (hit) continue;
        const window = Math.max(0, 1 - (d / l.distance) ** 4);
        seen += (cos * window * window) / Math.max(d ** l.decay, 0.01);
      }
      direct[o * 3]! += (l.color.r * seen) / LAMP_SAMPLES;
      direct[o * 3 + 1]! += (l.color.g * seen) / LAMP_SAMPLES;
      direct[o * 3 + 2]! += (l.color.b * seen) / LAMP_SAMPLES;
    }
    // Panels: radiance × solid angle, sampled over their area (three.js uses the same units).
    for (const l of panels) {
      let seen = 0;
      const shift = Math.abs(Math.sin(o * 78.233) * 43758.5453) % 1;
      for (let s = 0; s < PANEL_SAMPLES; s++) {
        const u = ((s + 0.5) / PANEL_SAMPLES + shift) % 1, w = (radicalInverse(s) + shift * 7.31) % 1;
        v.copy(l.at).addScaledVector(l.x, u - 0.5).addScaledVector(l.y, w - 0.5).sub(origin);
        const d = v.length();
        ray.origin.copy(origin);
        ray.direction.copy(v).divideScalar(d);
        const cos = ray.direction.dot(normal), out = -ray.direction.dot(l.facing);
        if (cos <= 0 || out <= 0 || bvh.raycastFirst(ray, THREE.DoubleSide, 0, d - 0.03)) continue;
        seen += Math.min((cos * out * l.area) / (d * d), Math.PI);
      }
      direct[o * 3]! += (l.color.r * seen) / PANEL_SAMPLES;
      direct[o * 3 + 1]! += (l.color.g * seen) / PANEL_SAMPLES;
      direct[o * 3 + 2]! += (l.color.b * seen) / PANEL_SAMPLES;
    }
  }

  // ---- pass 2: one bounce off the coloured surfaces, and ambient occlusion
  const light = new Float32Array(N * 3), ao = new Float32Array(N).fill(1);
  const tx = new THREE.Vector3(), ty = new THREE.Vector3();
  for (let i = 0; i < texels.length; i++) {
    if (i % 8000 === 0) await breathe(i, "bounce");
    const o = texels[i]!;
    normal.fromArray(Q, o * 3).normalize();
    origin.fromArray(P, o * 3).addScaledVector(normal, BIAS);
    tx.set(Math.abs(normal.x) > 0.9 ? 0 : 1, Math.abs(normal.x) > 0.9 ? 1 : 0, 0).cross(normal).normalize();
    ty.crossVectors(normal, tx);
    const spin = ((Math.sin(o * 12.9898) * 43758.5453) % 1) * Math.PI * 2;
    let back = 0, occluded = 0;
    const sum = [0, 0, 0];
    for (let s = 0; s < GATHER_SAMPLES; s++) {
      // Cosine-weighted hemisphere, so every ray counts the same.
      const r2 = (s + 0.5) / GATHER_SAMPLES, r = Math.sqrt(r2), phi = radicalInverse(s) * Math.PI * 2 + spin;
      ray.origin.copy(origin);
      ray.direction.copy(tx).multiplyScalar(Math.cos(phi) * r).addScaledVector(ty, Math.sin(phi) * r).addScaledVector(normal, Math.sqrt(1 - r2));
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
      if (!hit) continue;
      const f = Math.floor(triangle(hit.faceIndex!));
      if (hit.face!.normal.dot(ray.direction) > 0) {
        if (hit.distance < 0.5) back++;
        continue;
      }
      if (hit.distance < AO_REACH) occluded += (1 - hit.distance / AO_REACH) ** 1.3;
      if (triUV[f * 6]! < 0) continue;
      // Light arriving at the hit point: interpolate its atlas position inside the triangle.
      const b = THREE.Triangle.getBarycoord(hit.point, a[0]!.fromArray(pos, f * 9), a[1]!.fromArray(pos, f * 9 + 3), a[2]!.fromArray(pos, f * 9 + 6), v);
      if (!b) continue;
      const hx = Math.round((triUV[f * 6]! * b.x + triUV[f * 6 + 2]! * b.y + triUV[f * 6 + 4]! * b.z) * width - 0.5);
      const hy = Math.round((triUV[f * 6 + 1]! * b.x + triUV[f * 6 + 3]! * b.y + triUV[f * 6 + 5]! * b.z) * height - 0.5);
      const h = (hy * width + hx) * 3;
      for (let k = 0; k < 3; k++) sum[k]! += (direct[h + k] ?? 0) * triAlbedo[f * 3 + k]! * 0.85;
    }
    // Texels buried in another object (a wall's foot under the slab) take their neighbour's light.
    if (back > GATHER_SAMPLES * 0.35) {
      used[o] = 0;
      continue;
    }
    for (let k = 0; k < 3; k++) light[o * 3 + k] = direct[o * 3 + k]! + sum[k]! / GATHER_SAMPLES;
    ao[o] = 1 - 0.85 * (occluded / GATHER_SAMPLES);
  }

  // ---- smooth sampling noise inside each face, then grow faces into unused texels
  const smooth = (data: Float32Array, stride: number) => {
    for (let pass = 0; pass < 2; pass++) {
      const src = data.slice();
      for (const c of charts) {
        for (let y = c.y; y < c.y + c.h; y++) {
          for (let x = c.x; x < c.x + c.w; x++) {
            const o = y * width + x;
            if (!used[o]) continue;
            for (let k = 0; k < stride; k++) {
              let s = 0, w = 0;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  const X = x + dx, Y = y + dy, q = Y * width + X;
                  if (X < c.x || Y < c.y || X >= c.x + c.w || Y >= c.y + c.h || !used[q]) continue;
                  const g = (dx ? 1 : 2) * (dy ? 1 : 2);
                  s += src[q * stride + k]! * g;
                  w += g;
                }
              }
              data[o * stride + k] = s / w;
            }
          }
        }
      }
    }
  };
  smooth(ao, 1);
  smooth(light, 3);
  for (let pass = 0; pass < 24; pass++) {
    const grow: number[] = [];
    for (const c of charts) {
      for (let y = c.y; y < c.y + c.h; y++) {
        for (let x = c.x; x < c.x + c.w; x++) {
          const o = y * width + x;
          if (used[o]) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const X = x + dx, Y = y + dy;
            if (X < c.x || Y < c.y || X >= c.x + c.w || Y >= c.y + c.h || !used[Y * width + X]) continue;
            grow.push(o, Y * width + X);
            break;
          }
        }
      }
    }
    if (!grow.length) break;
    for (let i = 0; i < grow.length; i += 2) {
      const to = grow[i]!, from = grow[i + 1]!;
      for (let k = 0; k < 3; k++) light[to * 3 + k] = light[from * 3 + k]!;
      ao[to] = ao[from]!;
      used[to] = 1;
    }
  }

  // ---- encode. three.js multiplies the light map by the occlusion too, so divide it out here.
  const values: number[] = [];
  const mean = [0, 0, 0];
  let upright = 0;
  for (const o of texels) {
    for (let k = 0; k < 3; k++) light[o * 3 + k]! /= Math.max(ao[o]!, 0.25);
    values.push(Math.max(light[o * 3]!, light[o * 3 + 1]!, light[o * 3 + 2]!));
    if (P[o * 3 + 1]! < 2 && P[o * 3 + 1]! > -0.1) {
      for (let k = 0; k < 3; k++) mean[k]! += light[o * 3 + k]! * ao[o]!;
      upright++;
    }
  }
  values.sort((x, y) => x - y);
  // Spots right beside a lamp are white anyway; a tight range keeps the dim gradients free of banding.
  const range = Math.min(3.2, Math.ceil(values[Math.floor(values.length * 0.995)]! * 10) / 10);
  const send = async (kind: "light" | "ao", fill: (o: number, px: Uint8ClampedArray, i: number) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    for (let o = 0; o < N; o++) {
      fill(o, image.data, o * 4);
      image.data[o * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.93));
    await post(`${ZONE}-${kind}`, blob!);
    log(`${kind}: ${Math.round(blob!.size / 1024)} KB`);
  };
  const srgb = new THREE.Color();
  await send("light", (o, px, i) => {
    srgb.setRGB(Math.min(1, light[o * 3]! / range), Math.min(1, light[o * 3 + 1]! / range), Math.min(1, light[o * 3 + 2]! / range)).convertLinearToSRGB();
    px[i] = srgb.r * 255;
    px[i + 1] = srgb.g * 255;
    px[i + 2] = srgb.b * 255;
  });
  await send("ao", (o, px, i) => {
    px[i] = px[i + 1] = px[i + 2] = ao[o]! * 255;
  });
  const round = (x: number) => Math.round(x * 1000) / 1000;
  await post(`${ZONE}-meta`, new Blob([JSON.stringify({ signature, width, height, range, fill: mean.map((m) => round(m / upright)) })]));
}

async function post(name: string, body: Blob): Promise<void> {
  const r = await fetch(`/__lightmap/${name}`, { method: "POST", body, headers: { "x-lightmap": "1" } });
  if (!r.ok) throw new Error(`could not save ${name}: ${r.status}`);
}

function Baker({ log }: { log: (s: string) => void }) {
  const scene = useThree((s) => s.scene);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const t = performance.now();
    window.setTimeout(() => {
      bake(scene, log).then(
        () => log(`done in ${Math.round((performance.now() - t) / 1000)} s`),
        (e: unknown) => log(`failed: ${String(e)}`),
      );
    }, 500);
  }, [scene, log]);
  return null;
}

function Page() {
  const [lines, setLines] = useState<string[]>([]);
  const [log] = useState(() => (s: string) => setLines((old) => (old.at(-1)?.split(" ")[0] === s.split(" ")[0] ? [...old.slice(0, -1), s] : [...old, s])));
  const self = useRef({ x: 0, z: 100 });
  return (
    <div style={{ padding: 24 }}>
      <h1 style={{ fontSize: 18 }}>Baking “{ZONE}”</h1>
      <pre id="log">{lines.join("\n")}</pre>
      <div style={{ width: 64, height: 64 }}>
        <Canvas frameloop="never">
          <Environment floor={FLOOR[ZONE]} selfPos={self} lang="id" meetingStage={null} />
          <Baker log={log} />
        </Canvas>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Page />);
