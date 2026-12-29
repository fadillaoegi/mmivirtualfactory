import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FILL } from "./lightmap";
import type { Motion } from "./Avatar";

/**
 * Skeleton animation for guests and guides. The avatar is still described as simple parts (JSX);
 * on mount they are fused into one skinned mesh per material and bound to a 15-bone skeleton, so
 * knees, elbows and the waist bend smoothly and an avatar costs one or two draw calls.
 *
 * A part says which bones move it with `userData={rig("arm", side)}`; untagged parts follow the
 * chest. Clips are plain Three.js AnimationClips, shared by every avatar and cross-faded.
 */
type Part = "head" | "torso" | "coat" | "leg" | "arm";
export const rig = (part: Part, side: -1 | 0 | 1 = 0) => ({ rig: part, side });

const HIP_Y = 0.78;
/** Rest pose: bone → [parent, x, y, z] in avatar space (metres); ± bones take the side's sign. */
function restPose(armX: number, legX: number): Record<string, [string | null, number, number, number]> {
  const bones: Record<string, [string | null, number, number, number]> = {
    hips: [null, 0, HIP_Y, 0],
    spine: ["hips", 0, 0.95, 0],
    chest: ["spine", 0, 1.15, 0],
    head: ["chest", 0, 1.42, 0],
  };
  for (const [s, k] of [["L", -1], ["R", 1]] as const) {
    bones[`arm${s}`] = ["chest", k * armX, 1.34, 0];
    bones[`fore${s}`] = [`arm${s}`, k * armX, 1.08, 0];
    bones[`hand${s}`] = [`fore${s}`, k * armX, 0.84, 0];
    bones[`thigh${s}`] = ["hips", k * legX, HIP_Y, 0];
    bones[`shin${s}`] = [`thigh${s}`, k * legX, 0.42, 0];
    bones[`foot${s}`] = [`shin${s}`, k * legX, 0.06, 0];
  }
  return bones;
}

const fade = (y: number, at: number, half: number) => THREE.MathUtils.smoothstep(y, at - half, at + half);

/** Up to two bones per vertex, blended across each joint. */
function influences(part: Part | undefined, side: number, x: number, y: number, z: number): [string, number][] {
  const s = side < 0 ? "L" : "R";
  switch (part) {
    case "head":
      return [["head", 1]];
    case "arm": {
      const upper = fade(y, 1.08, 0.055);
      if (y > 0.9) return [[`arm${s}`, upper], [`fore${s}`, 1 - upper]];
      const fore = fade(y, 0.84, 0.03);
      return [[`fore${s}`, fore], [`hand${s}`, 1 - fore]];
    }
    case "leg": {
      const thigh = fade(y, 0.42, 0.06);
      if (y > 0.2) return [[`thigh${s}`, thigh], [`shin${s}`, 1 - thigh]];
      return y < 0.09 ? [[`foot${s}`, 1]] : [[`shin${s}`, 1]];
    }
    case "coat":
      // Skirts of the coat hang from the hips but give way to the thigh beneath them.
      if (y < 0.76) {
        const give = Math.min(0.85, (0.76 - y) * 3) * (z > 0 ? 1 : 0.25);
        return [["hips", 1 - give], [x < 0 ? "thighL" : "thighR", give]];
      }
      return torso(y);
    case "torso":
      return torso(y);
    default:
      return [["chest", 1]];
  }
}
function torso(y: number): [string, number][] {
  if (y > 1.05) {
    const c = fade(y, 1.15, 0.08);
    return [["chest", c], ["spine", 1 - c]];
  }
  const c = fade(y, 0.93, 0.07);
  return [["spine", c], ["hips", 1 - c]];
}

// ---------------------------------------------------------------- clips

type Key = readonly [x: number, y?: number, z?: number];
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
function rotation(bone: string, times: number[], keys: readonly Key[]): THREE.QuaternionKeyframeTrack {
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, keys.flatMap(([x, y = 0, z = 0]) => quat.setFromEuler(euler.set(x, y, z)).toArray()));
}
const height = (times: number[], dy: number[]) => new THREE.VectorKeyframeTrack("hips.position", times, dy.flatMap((d) => [0, HIP_Y + d, 0]));

function buildClips() {
  const q = [0, 0.25, 0.5, 0.75, 1];
  /** The same motion half a cycle later, for the other leg or arm. */
  const half = <T,>(k: readonly T[]): T[] => [k[2]!, k[3]!, k[0]!, k[1]!, k[2]!];
  // Negative x swings a limb forward (avatars face +z). Keys: contact, stance, push-off, swing.
  const thigh: Key[] = [[-0.52], [-0.08], [0.46], [-0.3], [-0.52]];
  const shin: Key[] = [[0.08], [0.16], [0.42], [1.05], [0.08]];
  const foot: Key[] = [[-0.24], [0], [0.4], [0.12], [-0.24]];
  const arm: Key[] = [[0.44], [0.05], [-0.42], [0], [0.44]];
  const fore: Key[] = [[-0.2], [-0.3], [-0.62], [-0.36], [-0.2]];
  const mirrorZ = (k: readonly Key[], z: number): Key[] => k.map(([x]) => [x, 0, z]);
  const walk = new THREE.AnimationClip("walk", 1, [
    height(q, [-0.028, 0.012, -0.028, 0.012, -0.028]),
    rotation("hips", q, [[0.03, 0.09], [0.03, 0, 0.025], [0.03, -0.09], [0.03, 0, -0.025], [0.03, 0.09]]),
    rotation("spine", q, [[0.03, -0.07], [0.02], [0.03, 0.07], [0.02], [0.03, -0.07]]),
    rotation("chest", q, [[0.02, -0.1], [0.02], [0.02, 0.1], [0.02], [0.02, -0.1]]),
    rotation("head", q, [[-0.05, 0.07], [-0.03], [-0.05, -0.07], [-0.03], [-0.05, 0.07]]),
    rotation("thighL", q, thigh), rotation("thighR", q, half(thigh)),
    rotation("shinL", q, shin), rotation("shinR", q, half(shin)),
    rotation("footL", q, foot), rotation("footR", q, half(foot)),
    rotation("armL", q, mirrorZ(arm, -0.05)), rotation("armR", q, mirrorZ(half(arm), 0.05)),
    rotation("foreL", q, fore), rotation("foreR", q, half(fore)),
    rotation("handL", [0], [[0]]), rotation("handR", [0], [[0]]),
  ]);

  const b = [0, 1.1, 2.2, 3.3, 4.4];
  const still = (bone: string, key: Key = [0]) => rotation(bone, [0], [key]);
  const idle = new THREE.AnimationClip("idle", 4.4, [
    height(b, [0, -0.004, 0, -0.004, 0]),
    rotation("hips", b, [[0, 0, 0.012], [0, 0.01, 0], [0, 0, -0.012], [0, -0.01, 0], [0, 0, 0.012]]),
    rotation("spine", b, [[0], [0.018], [0], [0.018], [0]]),
    rotation("chest", b, [[-0.012], [0.02], [-0.012], [0.02], [-0.012]]),
    rotation("head", b, [[0, 0.06], [0.03, 0.02], [0, -0.07], [-0.02, 0], [0, 0.06]]),
    still("thighL", [0, 0, -0.012]), still("thighR", [0, 0, 0.012]),
    still("shinL"), still("shinR"), still("footL"), still("footR"),
    rotation("armL", b, [[0.02, 0, -0.05], [-0.02, 0, -0.07], [0.02, 0, -0.05], [-0.02, 0, -0.07], [0.02, 0, -0.05]]),
    rotation("armR", b, [[-0.02, 0, 0.05], [0.02, 0, 0.07], [-0.02, 0, 0.05], [0.02, 0, 0.07], [-0.02, 0, 0.05]]),
    still("foreL", [-0.12]), still("foreR", [-0.12]), still("handL"), still("handR"),
  ]);

  const sit = new THREE.AnimationClip("sit", 4.4, [
    height([0], [0]),
    still("hips"),
    rotation("spine", b, [[0.03], [0.05], [0.03], [0.05], [0.03]]),
    rotation("chest", b, [[0.02], [0.04], [0.02], [0.04], [0.02]]),
    rotation("head", b, [[-0.04, 0.09], [-0.02, 0], [-0.04, -0.09], [0, 0], [-0.04, 0.09]]),
    still("thighL", [-Math.PI / 2, 0, -0.03]), still("thighR", [-Math.PI / 2, 0, 0.03]),
    still("shinL", [Math.PI / 2]), still("shinR", [Math.PI / 2]), still("footL"), still("footR"),
    still("armL", [-0.42, 0, -0.04]), still("armR", [-0.42, 0, 0.04]),
    still("foreL", [-0.75, 0, 0.18]), still("foreR", [-0.75, 0, -0.18]), still("handL"), still("handR"),
  ]);

  const w = [0, 0.35, 0.7, 1.05, 1.4];
  const wave = new THREE.AnimationClip("wave", 1.4, [
    still("armR", [-0.25, 0, 2.35]),
    rotation("foreR", w, [[0, 0, 0.75], [0, 0, 0.05], [0, 0, 0.75], [0, 0, 0.05], [0, 0, 0.75]]),
    rotation("handR", w, [[0, 0, 0.2], [0, 0, -0.2], [0, 0, 0.2], [0, 0, -0.2], [0, 0, 0.2]]),
  ]);
  return { walk, idle, sit, wave };
}
let clips: ReturnType<typeof buildClips> | null = null;

// ---------------------------------------------------------------- skinning

const colour = new THREE.Color();
const v = new THREE.Vector3();

function groupKey(m: THREE.MeshStandardMaterial): string {
  return [m.map?.uuid, m.transparent, m.opacity, m.alphaTest, m.roughness, m.metalness, m.flatShading, m.side, m.polygonOffset].join("|");
}

/** Fuses the parts under `source` into skinned meshes; part colours move to vertex colours. */
function fuse(source: THREE.Object3D, boneIndex: Map<string, number>): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] {
  source.updateWorldMatrix(true, true);
  const inverse = source.matrixWorld.clone().invert();
  const groups = new Map<string, { material: THREE.MeshStandardMaterial; parts: THREE.BufferGeometry[] }>();
  source.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    let tagged: THREE.Object3D | null = o;
    while (tagged && tagged !== source && !tagged.userData["rig"]) tagged = tagged.parent;
    const part = tagged?.userData["rig"] as Part | undefined;
    const side = (tagged?.userData["side"] as number | undefined) ?? 0;
    const material = o.material;

    let g = (o.geometry as THREE.BufferGeometry).clone();
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    g.clearGroups();
    const pos = g.getAttribute("position");
    const n = pos.count;
    if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const rgb = new Float32Array(n * 3), index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    colour.copy(material.color);
    for (let i = 0; i < n; i++) {
      colour.toArray(rgb, i * 3);
      v.fromBufferAttribute(pos, i);
      influences(part, side, v.x, v.y, v.z).forEach(([bone, w], k) => {
        index[i * 4 + k] = boneIndex.get(bone)!;
        weight[i * 4 + k] = w;
      });
    }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));

    const key = groupKey(material);
    const entry = groups.get(key) ?? { material, parts: [] };
    entry.parts.push(g);
    groups.set(key, entry);
  });
  return [...groups.values()].map(({ material, parts }) => {
    const geometry = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const m = material.clone();
    m.color.set("#ffffff");
    m.vertexColors = true;
    // Lamp light of baked zones (black elsewhere); always bound so the shader never changes.
    m.lightMap = FILL;
    return { geometry, material: m };
  });
}

interface Live {
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  sit: THREE.AnimationAction;
  wave: THREE.AnimationAction;
  bones: Map<string, THREE.Bone>;
}

const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-dt * rate));

export function SkinnedRig({ children, motion, seated, seatHeight, male }: { children: ReactNode; motion?: RefObject<Motion>; seated: boolean; seatHeight: number; male: boolean }) {
  const root = useRef<THREE.Group>(null);
  const source = useRef<THREE.Group>(null);
  const live = useRef<Live | null>(null);
  const sitting = useRef(seated ? 1 : 0);
  const waving = useRef(0);
  const scaleY = male ? 1.04 : 1;

  useLayoutEffect(() => {
    const group = root.current, parts = source.current;
    if (!group || !parts) return;
    const pose = restPose(male ? 0.34 : 0.29, male ? 0.115 : 0.1);
    const bones = new Map<string, THREE.Bone>();
    for (const [name, [parent, x, y, z]] of Object.entries(pose)) {
      const bone = new THREE.Bone();
      bone.name = name;
      const from = parent ? pose[parent]! : null;
      bone.position.set(x - (from?.[1] ?? 0), y - (from?.[2] ?? 0), z - (from?.[3] ?? 0));
      if (parent) bones.get(parent)!.add(bone);
      bones.set(name, bone);
    }
    const hips = bones.get("hips")!;
    hips.updateMatrixWorld(true); // detached, so "world" is avatar space: the bind pose
    const list = [...bones.values()];
    const skeleton = new THREE.Skeleton(list);
    const fused = fuse(parts, new Map(list.map((b, i) => [b.name, i])));
    parts.visible = false;
    // The source parts only serve as a description from here on; skip their matrix updates.
    parts.matrixWorldAutoUpdate = false;
    group.add(hips);
    const meshes = fused.map(({ geometry, material }) => {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      // Covers every pose, so Three.js never has to skin the vertices on the CPU to cull.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.35);
      group.add(mesh);
      return mesh;
    });

    clips ??= buildClips();
    const mixer = new THREE.AnimationMixer(hips);
    const start = (clip: THREE.AnimationClip, weight: number) => {
      const action = mixer.clipAction(clip);
      action.time = Math.random() * clip.duration;
      return action.setEffectiveWeight(weight).play();
    };
    live.current = { mixer, bones, walk: start(clips.walk, 0), idle: start(clips.idle, 1), sit: start(clips.sit, 0), wave: start(clips.wave, 0) };
    return () => {
      live.current = null;
      mixer.stopAllAction();
      mixer.uncacheRoot(hips);
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      hips.removeFromParent();
      skeleton.dispose();
      parts.visible = true;
      parts.matrixWorldAutoUpdate = true;
    };
  }, [male]);

  useFrame((_, rawDt) => {
    const l = live.current;
    if (!l) return;
    const dt = Math.min(rawDt, 0.1);
    const speed = seated ? 0 : THREE.MathUtils.clamp(motion?.current?.speed ?? 0, 0, 1);
    const sit = (sitting.current = approach(sitting.current, seated ? 1 : 0, 9, dt));
    const wave = (waving.current = approach(waving.current, motion?.current?.wave && speed < 0.2 ? 1 : 0, 7, dt));
    l.sit.setEffectiveWeight(sit);
    l.walk.setEffectiveWeight(speed * (1 - sit));
    l.idle.setEffectiveWeight((1 - speed) * (1 - sit) + 1e-4);
    // The mixer averages by weight; a heavy wave takes over the one arm it animates.
    l.wave.setEffectiveWeight(wave < 0.01 ? 0 : (wave / (1.02 - wave)) * 1.5);
    l.walk.setEffectiveTimeScale(0.55 + speed * 1.15);
    l.mixer.update(dt);

    // Seats differ in height: drop the pelvis onto the seat and fit the shins to the floor.
    if (root.current) root.current.position.y = sit * (seatHeight - HIP_Y * scaleY);
    const shin = 1 + sit * (Math.max(0.32, seatHeight / scaleY - 0.06) / 0.36 - 1);
    for (const s of ["L", "R"]) {
      l.bones.get(`shin${s}`)!.scale.y = shin;
      l.bones.get(`foot${s}`)!.scale.y = 1 / shin;
    }
  });

  return (
    <group ref={root} scale={[1, scaleY, 1]}>
      <group ref={source}>{children}</group>
    </group>
  );
}
