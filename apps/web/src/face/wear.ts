import type { CharacterId } from "@mmivf/shared";
import * as THREE from "three";
import type { ReadyFace } from "./store";
import { paintHead, pointsOf, shapeOffsets, type RGB } from "./warp";

/** Bones whose skin may be bare. Cloth over them keeps its colour: the shader also looks at the colour. */
const BARE = /Hand|Finger|Thumb|Forearm|UpperArm|Neck|Head/;

interface Pull {
  /** Moved vertices, and for each the four nearest face points with their share of the movement. */
  vertices: Uint32Array;
  points: Uint16Array;
  shares: Float32Array;
}
const pulls = new Map<CharacterId, Pull>();
const EYES = [[33, 133, 159, 145], [263, 362, 386, 374]] as const;
const LIPS = [13, 14, 61, 291] as const;

/** Which face points move which vertices; the same for every guest with this character. */
function pullFor(id: CharacterId, geometry: THREE.BufferGeometry, place: THREE.Matrix4): Pull {
  let pull = pulls.get(id);
  if (pull) return pull;
  const position = geometry.getAttribute("position"), uv = geometry.getAttribute("uv"), { at } = pointsOf(id);
  const centre = at[4 * 3]!;
  const vertices: number[] = [], points: number[] = [], shares: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(place);
    const near: [number, number][] = [];
    for (let k = 0; k < 468; k++) {
      const d = Math.hypot(v.x - at[k * 3]!, v.y - at[k * 3 + 1]!, v.z - at[k * 3 + 2]!);
      if (near.length < 4 || d < near[3]![0]) {
        near.push([d, k]);
        near.sort((a, b) => a[0] - b[0]);
        near.length = Math.min(near.length, 4);
      }
    }
    const closest = near[0]![0];
    if (closest > 7) continue;
    const inside = uv.getX(i) < 0.36 && uv.getY(i) < 0.36;
    let use: [number, number][];
    // Eyeballs and teeth move as one piece, or they would be squashed.
    if (inside && uv.getX(i) > 0.19 && uv.getY(i) < 0.16) use = EYES[v.x < centre ? 0 : 1].map((k) => [0.25, k]);
    else if (inside) use = LIPS.map((k) => [0.25, k]);
    else {
      const fade = 1 - THREE.MathUtils.smoothstep(closest, 1, 7);
      const weights = near.map(([d]) => 1 / (d * d + 0.05)), total = weights.reduce((a, b) => a + b, 0);
      use = near.map(([, k], n) => [(weights[n]! / total) * fade, k]);
    }
    vertices.push(i);
    for (const [share, k] of use) {
      points.push(k);
      shares.push(share);
    }
  }
  pull = { vertices: Uint32Array.from(vertices), points: Uint16Array.from(points), shares: Float32Array.from(shares) };
  pulls.set(id, pull);
  return pull;
}

function reshape(id: CharacterId, geometry: THREE.BufferGeometry, place: THREE.Matrix4, shape: readonly number[]): THREE.BufferAttribute {
  const { vertices, points, shares } = pullFor(id, geometry, place), offsets = shapeOffsets(id, shape);
  const position = (geometry.getAttribute("position") as THREE.BufferAttribute).clone();
  // Offsets are in the character's space, vertices in the mesh's.
  const back = new THREE.Matrix3().setFromMatrix4(place.clone().invert());
  const d = new THREE.Vector3();
  vertices.forEach((i, n) => {
    d.set(0, 0, 0);
    for (let j = n * 4; j < n * 4 + 4; j++) {
      const p = points[j]! * 3, s = shares[j]!;
      d.x += offsets[p]! * s;
      d.y += offsets[p + 1]! * s;
      d.z += offsets[p + 2]! * s;
    }
    d.applyMatrix3(back);
    position.setXYZ(i, position.getX(i) + d.x, position.getY(i) + d.y, position.getZ(i) + d.z);
  });
  return position;
}

/** 1 where a vertex hangs on a bone that may be bare skin. Added once to the character's shared geometry. */
function markBare(geometry: THREE.BufferGeometry, bones: readonly THREE.Object3D[]): void {
  if (geometry.getAttribute("bare")) return;
  const index = geometry.getAttribute("skinIndex"), weight = geometry.getAttribute("skinWeight");
  const bare = bones.map((b) => (BARE.test(b.name) ? 1 : 0));
  const out = new Float32Array(index.count);
  for (let i = 0; i < out.length; i++) for (let k = 0; k < 4; k++) out[i]! += bare[index.getComponent(i, k)]! * weight.getComponent(i, k);
  geometry.setAttribute("bare", new THREE.BufferAttribute(out, 1));
}

/** The character's body material with its bare skin in the guest's tone. */
function toned(material: THREE.MeshStandardMaterial, from: RGB, gain: RGB): THREE.MeshStandardMaterial {
  const tone = material.clone();
  const linear = (c: RGB) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
  const own = linear(from), guest = linear([from[0] * gain[0], from[1] * gain[1], from[2] * gain[2]]);
  const ratio = new THREE.Vector3(guest.r / Math.max(own.r, 0.004), guest.g / Math.max(own.g, 0.004), guest.b / Math.max(own.b, 0.004));
  tone.onBeforeCompile = (shader) => {
    shader.uniforms["skinFrom"] = { value: own };
    shader.uniforms["skinGain"] = { value: ratio };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float bare;\nvarying float vBare;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvBare = bare;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 skinFrom;\nuniform vec3 skinGain;\nvarying float vBare;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec3 seen = diffuseColor.rgb, own = skinFrom;
          float off = distance(seen / (dot(seen, vec3(1.0)) + 1e-4), own / (dot(own, vec3(1.0)) + 1e-4));
          diffuseColor.rgb *= mix(vec3(1.0), skinGain, smoothstep(0.3, 0.7, vBare) * (1.0 - smoothstep(0.1, 0.2, off)));
        }`,
      );
  };
  tone.customProgramCacheKey = () => "guest-skin";
  return tone;
}

/** Pixels of a character's own head, kept because many guests may share a character. */
const heads = new Map<string, ImageData>();
function headPixels(id: CharacterId, image: CanvasImageSource, size: number): ImageData {
  const key = `${id}:${size}`;
  let pixels = heads.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (!pixels) {
    ctx.drawImage(image, 0, 0, size, size);
    pixels = ctx.getImageData(0, 0, size, size);
    heads.set(key, pixels);
  }
  return new ImageData(new Uint8ClampedArray(pixels.data), size, size);
}

/** One guest at a time, with a breath in between: a full room must not freeze while faces arrive. */
let queue: Promise<unknown> = Promise.resolve();
export function inTurn<T>(work: () => T): Promise<T> {
  const next = queue.then(() => new Promise<void>((r) => setTimeout(r, 0))).then(work);
  queue = next.catch(() => undefined);
  return next;
}

/** Gives a character the guest's face, shape and skin. Returns how to undo it. */
export function wear(id: CharacterId, meshes: readonly THREE.SkinnedMesh[], place: THREE.Matrix4, bones: readonly THREE.Object3D[], face: ReadyFace, size: number): () => void {
  const before = meshes.map((m) => ({ m, geometry: m.geometry, material: m.material as THREE.MeshStandardMaterial }));
  const made: { dispose: () => void }[] = [];
  const moved = new Map<THREE.BufferAttribute, THREE.BufferAttribute>();
  let tone: { from: RGB; gain: RGB } | null = null;
  const partOf = (m: THREE.MeshStandardMaterial) => m.userData["part"] as string | undefined;
  for (const { m, material } of before) {
    if (partOf(material) !== "head") continue;
    const pixels = headPixels(id, material.map!.image as CanvasImageSource, size);
    tone = paintHead(pixels, id, face.patch, face.skin, face.iris);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d")!.putImageData(pixels, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const own = material.clone();
    own.map = map;
    // The relief is another person's pores and wrinkles.
    own.normalScale = new THREE.Vector2(0.35, 0.35);
    m.material = own;
    made.push(map, own);
  }
  for (const { m, geometry, material } of before) {
    if (partOf(material) === "body") {
      markBare(geometry, bones);
      if (tone) {
        const body = toned(material, tone.from, tone.gain);
        m.material = body;
        made.push(body);
      }
      continue;
    }
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    let shaped = moved.get(position);
    if (!shaped) moved.set(position, (shaped = reshape(id, geometry, place, face.shape)));
    // Everything but the positions stays shared with the other people of this character.
    const own = new THREE.BufferGeometry();
    own.setIndex(geometry.index);
    for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, name === "position" ? shaped : attribute);
    own.boundingSphere = geometry.boundingSphere;
    m.geometry = own;
    made.push(own);
  }
  return () => {
    for (const { m, geometry, material } of before) {
      m.geometry = geometry;
      m.material = material;
    }
    for (const x of made) x.dispose();
  };
}
