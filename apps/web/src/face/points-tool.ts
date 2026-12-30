/**
 * Development tool, not part of the build: finds the 478 face points on every character, so a scanned
 * face can be laid onto any of them. Open `/face-points.html` on the dev server after the characters
 * change; it saves `src/face/points.json`. See docs/RENDERING.md.
 */
import { CHARACTER_IDS } from "@mmivf/shared";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FaceLandmarker } from "@mediapipe/tasks-vision";
import { faceDetector } from "./detector";

const SIZE = 640;
const log = (s: string) => (document.getElementById("log")!.textContent += `${s}\n`);
const detector = await faceDetector();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
const textures = new THREE.TextureLoader();
const out: Record<string, { uv: number[]; at: number[]; seen: number[]; iris: number[] }> = {};
/** Eyeballs, teeth and tongue sit in the lower left of the texture; the face is above them. */
const INSIDE = (u: number, v: number) => u < 0.36 && v < 0.36;

for (const id of CHARACTER_IDS) {
  const gltf = await new GLTFLoader().loadAsync(`/characters/${id}.glb`);
  gltf.scene.updateMatrixWorld(true);
  const map = await textures.loadAsync(`/characters/${id}-head.webp`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#8a8f94");
  scene.add(new THREE.AmbientLight("#fff", 2.2), new THREE.DirectionalLight("#fff", 1.2).translateZ(5));
  let head!: THREE.Mesh;
  gltf.scene.traverse((o) => {
    // Hair, masks and helmets would hide points; the bare head has them all.
    if (!(o instanceof THREE.SkinnedMesh) || (o.material as THREE.Material).name !== "head") return;
    head = new THREE.Mesh(o.geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    head.applyMatrix4(o.matrixWorld);
    head.updateMatrixWorld(true);
  });
  scene.add(head);
  // The skin alone, to look through the eyes and the mouth.
  const skin = new THREE.Mesh(head.geometry.clone(), head.material);
  skin.applyMatrix4(head.matrixWorld);
  skin.updateMatrixWorld(true);
  const faces: number[] = [];
  {
    const i = head.geometry.index!, t = head.geometry.getAttribute("uv");
    for (let k = 0; k < i.count; k += 3) {
      const tri = [i.getX(k), i.getX(k + 1), i.getX(k + 2)];
      if (tri.every((a) => !INSIDE(t.getX(a), t.getY(a)))) faces.push(...tri);
    }
    // Only the piece of texture with the nose on it: a scarf is part of the same mesh but not of the face.
    const group = Array.from({ length: t.count }, (_, a) => a);
    const root = (a: number): number => (group[a] === a ? a : (group[a] = root(group[a]!)));
    for (let k = 0; k < faces.length; k += 3) for (const o of [1, 2]) group[root(faces[k + o]!)] = root(faces[k]!);
    let nose = faces[0]!, nearest = Infinity;
    for (const a of faces) {
      const far = Math.hypot(t.getX(a) - 0.5, t.getY(a) - 0.652);
      if (far < nearest) [nose, nearest] = [a, far];
    }
    const piece = root(nose), kept: number[] = [];
    for (let k = 0; k < faces.length; k += 3) if (root(faces[k]!) === piece) kept.push(faces[k]!, faces[k + 1]!, faces[k + 2]!);
    faces.splice(0, faces.length, ...kept);
    skin.geometry.setIndex(faces);
  }
  const bone = gltf.scene.getObjectByName("Bip01_Head")!.getWorldPosition(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 500);
  camera.position.set(bone.x, bone.y + 6, bone.z + 110);
  camera.lookAt(bone.x, bone.y + 6, bone.z);
  camera.updateMatrixWorld(true);
  renderer.render(scene, camera);
  const picture = document.createElement("canvas");
  picture.width = picture.height = SIZE;
  const ctx = picture.getContext("2d")!;
  ctx.drawImage(renderer.domElement, 0, 0);
  const face = detector.detect(picture).faceLandmarks[0];
  if (!face) {
    log(`${id}: NO FACE FOUND`);
    document.getElementById("shots")!.append(picture);
    continue;
  }
  const ray = new THREE.Raycaster();
  const uv: number[] = [], at: number[] = [];
  let missed = 0;
  const p = head.geometry.getAttribute("position"), t = head.geometry.getAttribute("uv");
  for (const point of face) {
    ray.setFromCamera(new THREE.Vector2(point.x * 2 - 1, 1 - point.y * 2), camera);
    const hit = ray.intersectObject(skin)[0];
    let place = hit?.point, tex = hit?.uv;
    if (!hit) {
      // Just off the outline: take the vertex that passes closest to the ray.
      missed += 1;
      let best = Infinity;
      const v = new THREE.Vector3();
      for (const k of faces) {
        v.fromBufferAttribute(p, k).applyMatrix4(head.matrixWorld);
        const d = ray.ray.distanceSqToPoint(v);
        if (d < best) {
          best = d;
          place = v.clone();
          tex = new THREE.Vector2(t.getX(k), t.getY(k));
        }
      }
    }
    uv.push(...[tex!.x, tex!.y].map((x) => Math.round(x * 1e4) / 1e4));
    at.push(...place!.toArray().map((x) => Math.round(x * 100) / 100));
    ctx.fillStyle = hit ? "#0f0" : "#f00";
    ctx.fillRect(point.x * SIZE - 1, point.y * SIZE - 1, 2, 2);
  }
  const eye = (n: number) => {
    ray.setFromCamera(new THREE.Vector2(face[n]!.x * 2 - 1, 1 - face[n]!.y * 2), camera);
    const h = ray.intersectObject(head)[0]?.uv;
    return h && INSIDE(h.x, h.y) ? [Math.round(h.x * 1e4) / 1e4, Math.round(h.y * 1e4) / 1e4] : [];
  };
  out[id] = { uv, at, seen: face.flatMap((q) => [q.x, -q.y, -q.z].map((x) => Math.round(x * 1e4))), iris: eye(468) };
  document.getElementById("shots")!.append(picture);
  log(`${id}: ${face.length} points, ${missed} beside the outline; nose uv ${uv[2]},${uv[3]}; left eye uv ${uv[66]},${uv[67]}`);
}
// All heads share one texture layout. A point that landed on hair in front of the face stands out.
const middle = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
for (let i = 0; i < 468; i++) {
  const all = Object.values(out);
  const [u, v] = [middle(all.map((c) => c.uv[i * 2]!)), middle(all.map((c) => c.uv[i * 2 + 1]!))];
  for (const c of all) if (Math.hypot(c.uv[i * 2]! - u, c.uv[i * 2 + 1]! - v) > 0.035) [c.uv[i * 2], c.uv[i * 2 + 1]] = [u, v];
}
const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
const triangles: number[] = [];
for (let i = 0; i < edges.length; i += 3) triangles.push(edges[i]!.start, edges[i + 1]!.start, edges[i + 2]!.start);
log(`${edges.length} edges, ${triangles.length / 3} triangles, outline ${FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.length}`);
(window as unknown as { points: unknown }).points = { triangles, outline: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map((e) => e.start), characters: out };
document.title = "done";
