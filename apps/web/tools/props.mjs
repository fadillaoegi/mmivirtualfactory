/**
 * Prepares the photoscanned props of the realistic look: picks the parts that are used, puts them
 * at the origin, simplifies them and shrinks their textures to WebP.
 *
 *   node tools/props.mjs <folder with one Poly Haven glTF folder per asset> <node_modules folder>
 *
 * The second folder needs @gltf-transform/core, /functions, /extensions and meshoptimizer; they are
 * not project dependencies (install them anywhere). Needs ImageMagick. Output: public/props/.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [source, modules] = process.argv.slice(2);
if (!source || !modules) throw new Error("usage: node tools/props.mjs <models folder> <node_modules folder>");
const out = join(import.meta.dirname, "../public/props");
mkdirSync(out, { recursive: true });
const resolver = createRequire(join(resolve(modules), "x.js"));
const use = async (name) => import(pathToFileURL(resolver.resolve(name)).href);
const { NodeIO } = await use("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await use("@gltf-transform/extensions");
const { dedup, flatten, getBounds, join: joinMeshes, prune, quantize, simplify, weld } = await use("@gltf-transform/functions");
const { MeshoptSimplifier } = await use("meshoptimizer");
await MeshoptSimplifier.ready;

/** id → [asset, which nodes (all if null), share of triangles kept, texture size, allowed deviation] */
const PROPS = {
  microscope: ["industrial_microscope", /microscope$/, 0.3, 512, 0.004],
  glassware: ["chemistry_set", null, 0.35, 1024, 0.004],
  "dining-chair": ["dining_chair_02", null, 0.2, 512, 0.004],
  "garden-chair": ["outdoor_table_chair_set_01", /chair_01$/, 1, 512, 0],
  "money-tree": ["pachira_aquatica_01", /_c$/, 0.45, 1024, 0.02],
  calathea: ["calathea_orbifolia_01", /_a$/, 0.6, 512, 0.01],
  aloe: ["potted_plant_04", /_plant$/, 1, 512, 0],
  shrub: ["shrub_03", /_a$/, 1, 512, 0],
  periwinkle: ["periwinkle_plant", /_02_/, 0.45, 512, 0.02],
  sorrel: ["shrub_sorrel_01", null, 1, 512, 0],
  cabinet: ["modern_wooden_cabinet", null, 0.25, 1024, 0.003],
  "bay-lamp": ["hanging_industrial_lamp", null, 0.35, 512, 0.004],
  camera: ["security_camera_01", null, 0.2, 256, 0.004],
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [id, [asset, pick, ratio, size, error]] of Object.entries(PROPS)) {
  const doc = await io.read(join(source, asset, `${asset}.gltf`));
  const root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const node of scene.listChildren()) if (pick && !pick.test(node.getName())) node.dispose();
  if (pick) {
    // Standing on the origin, whatever its place was in the original group shot.
    const { min, max } = getBounds(scene);
    for (const node of scene.listChildren()) {
      const t = node.getTranslation();
      node.setTranslation([t[0] - (min[0] + max[0]) / 2, t[1], t[2] - (min[2] + max[2]) / 2]);
    }
  }
  await doc.transform(prune(), dedup(), flatten(), joinMeshes(), weld());
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  await doc.transform(prune(), quantize());
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const t of root.listTextures()) {
    const alpha = root.listMaterials().some((m) => m.getBaseColorTexture() === t && m.getAlphaMode() !== "OPAQUE");
    const data = execFileSync("magick", ["-", "-resize", `${size}x${size}`, ...(alpha ? ["-define", "webp:exact=true"] : ["-alpha", "off"]), "-quality", "82", "webp:-"], { input: Buffer.from(t.getImage()), maxBuffer: 1 << 28 });
    t.setImage(data).setMimeType("image/webp").setURI("");
  }
  writeFileSync(join(out, `${id}.glb`), await io.writeBinary(doc));
  let triangles = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) triangles += (p.getIndices()?.getCount() ?? 0) / 3;
  const { min, max } = getBounds(root.listScenes()[0]);
  console.log(id, Math.round(triangles), "triangles", Math.round(statSync(join(out, `${id}.glb`)).size / 1024), "KB", min.map((v, i) => `${v.toFixed(2)}..${max[i].toFixed(2)}`).join(" "), root.listMaterials().map((m) => m.getAlphaMode()).join());
}
