/**
 * Converts Microsoft Rocketbox avatars (MIT) into what the app loads: one small GLB plus WebP
 * textures per character, and one GLB of shared animation clips per body type.
 *
 *   node tools/characters.mjs <folder with the Rocketbox .fbx and .tga files>
 *
 * Needs ImageMagick (`magick`). Output: public/characters/. See docs/RENDERING.md.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("usage: node tools/characters.mjs <rocketbox folder>");
const out = join(import.meta.dirname, "../public/characters");
mkdirSync(out, { recursive: true });

/** id → FBX name and the prefix of its texture files. */
const CHARACTERS = {
  "woman-hijab": ["Female_Adult_06", "f202"],
  "woman-casual": ["Female_Adult_14", "f017"],
  "woman-suit": ["Business_Female_04", "f020"],
  "woman-lab": ["Medical_Female_01", "f152"],
  "woman-worker": ["Construction_Female_01", "f101"],
  "man-shirt": ["Male_Adult_08", "m014"],
  "man-jacket": ["Male_Adult_10", "m024"],
  "man-kurta": ["Male_Adult_15", "m204"],
  "man-suit": ["Business_Male_02", "m008"],
  "man-lab": ["Medical_Male_01", "m152"],
  "man-hygiene": ["Medical_Male_04", "m162"],
  "man-worker": ["Construction_Male_08", "m108"],
};
/** Helmets, masks and hairnets have their own texture set in the originals. */
const GEAR = { helmet: "gear", protection: "gear" };
/** clip → [file, samples per second, seconds kept]. Long idles are cut and cross-faded into a loop. */
const CLIPS = {
  idle: ["idle_neutral_01", 10, 12],
  walk: ["walk_neutral", 30],
  run: ["run_neutral", 30],
  sit: ["sit_chair_idle_neutral_01", 10, 12],
  wave: ["wave_01", 20],
};

// The FBX loader and the GLTF exporter expect a browser.
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onloadend();
    });
  }
};
const THREE = await import("three");
const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
const { mergeVertices } = await import("three/addons/utils/BufferGeometryUtils.js");

const load = (name) => {
  const b = readFileSync(join(source, `${name}.fbx`));
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "");
};
const save = async (name, scene, animations = []) => {
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false });
  writeFileSync(join(out, `${name}.glb`), Buffer.from(glb));
};
const kb = (file) => `${Math.round(statSync(join(out, file)).size / 1024)} KB`;

function character(fbx) {
  const root = load(fbx);
  let mesh;
  root.traverse((o) => {
    if (o.isSkinnedMesh) mesh = o;
  });
  for (const o of [...root.children]) if (o.isLight) o.removeFromParent();
  root.animations = [];
  const g = mesh.geometry;
  for (const key of Object.keys(g.attributes)) if (!["position", "normal", "uv", "skinIndex", "skinWeight"].includes(key)) g.deleteAttribute(key);
  // Gather the scattered material groups, then share vertices again: FBX geometry has no index.
  const order = [], groups = [];
  mesh.material.forEach((_, m) => {
    const start = order.length;
    for (const { start: s, count, materialIndex } of g.groups) if (materialIndex === m) for (let i = s; i < s + count; i++) order.push(i);
    groups.push([start, order.length - start, m]);
  });
  g.setIndex(order);
  const flat = g.toNonIndexed();
  const merged = mergeVertices(flat, 1e-4);
  merged.clearGroups();
  for (const [s, c, m] of groups) merged.addGroup(s, c, m);
  const w = merged.getAttribute("skinWeight"), weights = new Uint8Array(w.count * 4);
  for (let i = 0; i < w.count; i++) {
    const v = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], sum = v[0] + v[1] + v[2] + v[3];
    const q = v.map((x) => Math.round((x / sum) * 255));
    q[v.indexOf(Math.max(...v))] += 255 - q.reduce((a, b) => a + b);
    weights.set(q, i * 4);
  }
  merged.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4, true));
  mesh.geometry = merged;
  // The app builds its own materials; only the names travel.
  mesh.material = mesh.material.map((m) => Object.assign(new THREE.MeshStandardMaterial(), { name: GEAR[m.name.split("_").at(-1)] ?? m.name.split("_").at(-1) }));
  return root;
}

function textures(id, prefix) {
  const tga = (n) => join(source, `${prefix}_${n}.tga`);
  const run = (...args) => execFileSync("magick", args);
  const made = [];
  for (const file of ["body", "head", ...Object.keys(GEAR)]) {
    if (!existsSync(tga(`${file}_color`))) continue;
    const part = GEAR[file] ?? file, size = part === "gear" ? "512x512" : "1024x1024";
    made.push(part, `${part}-n`, `${part}-r`);
    run(tga(`${file}_color`), "-alpha", "off", "-resize", size, "-quality", "84", join(out, `${id}-${part}.webp`));
    run(tga(`${file}_normal`), "-alpha", "off", "-resize", size, "-quality", "86", join(out, `${id}-${part}-n.webp`));
    // Specular strength becomes roughness: bright (skin oil, leather) is smoother than cloth.
    run(tga(`${file}_specular`), "-colorspace", "Gray", "-resize", "512x512", "-negate", "-level", "0%,100%", "+level", "38%,96%", "-quality", "80", join(out, `${id}-${part}-r.webp`));
  }
  if (!existsSync(tga("opacity_color"))) return made;
  run(tga("opacity_color"), "-resize", "1024x1024", "-quality", "84", "-define", "webp:alpha-quality=90", "-define", "webp:exact=true", join(out, `${id}-hair.webp`));
  return [...made, "hair"];
}

function clip(name, file, fps, keep) {
  const root = load(`${file}.max`);
  const used = new Set();
  character.bones.forEach((b) => used.add(b));
  const src = root.animations[0];
  const duration = Math.min(src.duration, keep ?? Infinity);
  // A cut clip fades its last part into its beginning, so it loops without a jump.
  const fade = duration < src.duration ? 1.2 : 0;
  const frames = Math.round(duration * fps);
  const tracks = [];
  let speed = 0;
  for (const t of src.tracks) {
    const [bone, property] = t.name.split(".");
    if (!used.has(bone)) continue;
    const position = property === "position" && bone === "Bip01";
    if (property !== "quaternion" && !position) continue;
    const at = t.createInterpolant(), size = t.getValueSize();
    const end = t.times.at(-1);
    const drift = position ? [0, 2].map((k) => (t.values.at(k - 3) - t.values[k]) / end) : null;
    if (drift) speed = Math.hypot(...drift) / 100;
    const read = (time) => {
      const v = Array.from(at.evaluate(Math.min(time, end)));
      if (drift && speed > 0.3) {
        v[0] -= drift[0] * time;
        v[2] -= drift[1] * time;
      }
      return v;
    };
    const times = [], values = [];
    const a = new THREE.Quaternion(), b = new THREE.Quaternion();
    for (let f = 0; f <= frames; f++) {
      const time = (f / frames) * duration;
      let v = read(time);
      const k = fade ? Math.max(0, (time - (duration - fade)) / fade) : 0;
      if (k > 0 && size === 4) v = a.fromArray(v).slerp(b.fromArray(read(Math.max(0, time - duration) + 0)), k * k * (3 - 2 * k)).toArray();
      else if (k > 0) v = v.map((x, i) => x + (read(0)[i] - x) * k * k * (3 - 2 * k));
      times.push(time);
      values.push(...v);
    }
    const still = values.every((x, i) => Math.abs(x - values[i % size]) < 0.0015);
    const T = size === 4 ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    tracks.push(still ? new T(t.name, [0], values.slice(0, size)) : new T(t.name, times, values));
  }
  console.log(`  ${name}: ${duration.toFixed(2)} s, ${speed.toFixed(2)} m/s, ${tracks.filter((t) => t.times.length > 1).length}/${tracks.length} moving tracks`);
  return new THREE.AnimationClip(name, duration, tracks);
}

for (const [id, [fbx, prefix]] of Object.entries(CHARACTERS)) {
  const root = character(fbx);
  character.bones ??= [];
  if (!character.bones.length) root.traverse((o) => o.isBone && character.bones.push(o.name));
  const made = textures(id, prefix);
  await save(id, root);
  console.log(id, kb(`${id}.glb`), `${Math.round(made.reduce((sum, t) => sum + statSync(join(out, `${id}-${t}.webp`)).size, 0) / 1024)} KB of textures`);
}
for (const sex of ["m", "f"]) {
  console.log(`clips-${sex}`);
  const clips = Object.entries(CLIPS).map(([name, [file, fps, keep]]) => clip(name, `${sex}_${file}`, fps, keep));
  // Clips bind to bones by name; bare nodes are enough to carry them.
  const rig = new THREE.Object3D();
  for (const name of character.bones) rig.add(Object.assign(new THREE.Object3D(), { name }));
  await save(`clips-${sex}`, rig, clips);
  console.log(" ", kb(`clips-${sex}.glb`));
}
