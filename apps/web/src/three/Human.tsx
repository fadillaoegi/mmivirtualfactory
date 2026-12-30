import { characterFor, CHARACTERS, type CharacterId, type Look } from "@mmivf/shared";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Motion } from "./Avatar";
import { join, leave, timeFor, type Member } from "./crowd";
import { FILL } from "./lightmap";

/**
 * Realistic people: Microsoft Rocketbox characters (MIT, see public/characters/LICENSE.md) with
 * photographic textures and motion-captured clips. All of them share one skeleton, so the clips
 * are stored once per body type. Files are produced by `tools/characters.mjs`.
 */
const url = (file: string) => `/characters/${file}`;
/** Centimetres to metres, and a touch taller to suit the doors and furniture. */
const SCALE = 0.0105;
/** Ground speed of the recorded clips, m/s; playback is matched to the guest so feet don't slide. */
const PACE = { m: { walk: 1.4, run: 3.07 }, f: { walk: 1.29, run: 3.16 } };
const TOP_SPEED = 4.2;
/** Height of the chair in the recorded sitting clips, metres. */
const CHAIR = 0.47;

const HAS_GEAR: readonly CharacterId[] = ["woman-worker", "man-worker", "man-hygiene"];
const NO_HAIR: readonly CharacterId[] = [...HAS_GEAR, "man-kurta"];
/** Every image a character needs; people appear once all of them are there. */
function imagesOf(id: CharacterId): string[] {
  const parts = ["body", "head", ...(HAS_GEAR.includes(id) ? ["gear"] : [])];
  return [...parts.flatMap((p) => [p, `${p}-n`, `${p}-r`]), ...(NO_HAIR.includes(id) ? [] : ["hair"])].map((p) => url(`${id}-${p}.webp`));
}

const materials = new Map<CharacterId, Record<string, THREE.Material>>();
/** Shared by everyone wearing the same character. */
function materialsFor(id: CharacterId, images: readonly THREE.Texture[]): Record<string, THREE.Material> {
  let set = materials.get(id);
  if (!set) {
    const texture = (name: string, colour: boolean) => {
      const t = images[imagesOf(id).indexOf(url(`${id}-${name}.webp`))]!;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const part = (name: string, relief: number) =>
      new THREE.MeshStandardMaterial({
        map: texture(name, true),
        normalMap: texture(`${name}-n`, false),
        normalScale: new THREE.Vector2(relief, relief),
        roughnessMap: texture(`${name}-r`, false),
        lightMap: FILL,
      });
    set = {
      body: part("body", 1),
      head: part("head", 0.8),
      // Helmets, masks and hairnets.
      ...(HAS_GEAR.includes(id) && { gear: part("gear", 1) }),
      // Hair and lashes are cut-out cards; coverage from the alpha channel keeps strands soft. The
      // blend keeps the canvas opaque, or the page would shine through the strand edges.
      ...(!NO_HAIR.includes(id) && { opacity: new THREE.MeshStandardMaterial({ map: texture("hair", true), alphaTest: 0.35, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, roughness: 0.62, lightMap: FILL }) }),
    };
    for (const [part, m] of Object.entries(set)) m.userData["part"] = part;
    materials.set(id, set);
  }
  return set;
}

const fetchCharacter = (id: CharacterId) => {
  useLoader.preload(GLTFLoader, url(`${id}.glb`));
  useLoader.preload(THREE.TextureLoader, imagesOf(id));
};
/** Fetches the shared clips, plus the people who are about to appear. */
export function preload(ids: readonly CharacterId[]): void {
  for (const file of ["clips-m", "clips-f"]) useLoader.preload(GLTFLoader, url(`${file}.glb`));
  ids.forEach(fetchCharacter);
}

const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-dt * rate));

/**
 * Takes the ~80 bones out of the scene. three.js walks and recomputes every object in the scene on
 * each pass (picture, shadows, reflection), which for a room full of people cost more than drawing
 * them. Here the bones live in the person's own space, all parts share one skeleton, and
 * `pose()` recomputes it only when the person was animated.
 */
function detachBones(meshes: readonly THREE.SkinnedMesh[]): { bones: THREE.Object3D; place: THREE.Matrix4; skeleton: THREE.Skeleton; pose: () => void } {
  const first = meshes[0]!;
  // The model has no parent yet, so world space is the person's space.
  const place = first.matrixWorld.clone();
  const back = place.clone().invert();
  const skeleton = new THREE.Skeleton(first.skeleton.bones, first.skeleton.boneInverses.map((m) => m.clone().multiply(first.bindMatrix).multiply(back)));
  for (const m of meshes) {
    m.bindMode = THREE.DetachedBindMode;
    m.bind(skeleton, place);
  }
  let bones: THREE.Object3D = skeleton.bones[0]!;
  // Up to the branch that holds only bones; its parent (at the origin) also holds the meshes.
  const holdsMesh = (o: THREE.Object3D) => {
    let found = false;
    o.traverse((c) => (found ||= c === first));
    return found;
  };
  while (bones.parent && !holdsMesh(bones.parent)) bones = bones.parent;
  bones.removeFromParent();
  skeleton.update = () => {};
  return {
    bones,
    place,
    skeleton,
    pose: () => {
      bones.updateMatrixWorld(true);
      THREE.Skeleton.prototype.update.call(skeleton);
    },
  };
}

export default function Human({ look, motion, seated, seatHeight, fine = false }: { /** Seen from close by: a sharper face. */ fine?: boolean; look: Look; motion?: RefObject<Motion>; seated: boolean; seatHeight: number }) {
  const id = characterFor(look);
  const sex = CHARACTERS[id].look.gender === "female" ? "f" : "m";
  const model = useLoader(GLTFLoader, url(`${id}.glb`));
  const library = useLoader(GLTFLoader, url(`clips-${sex}.glb`));

  const images = useLoader(THREE.TextureLoader, imagesOf(id));

  const member = useRef<Member | null>(null);
  const rig = useMemo(() => {
    const root = clone(model.scene);
    const meshes: THREE.SkinnedMesh[] = [];
    const set = materialsFor(id, images);
    const lids: { bone: THREE.Object3D; rest: THREE.Vector3; closed: THREE.Vector3 }[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) {
        o.material = set[(o.material as THREE.Material).name] ?? set["body"]!;
        meshes.push(o);
        o.castShadow = true;
        o.receiveShadow = true;
        // Covers every pose (model space is centimetres), so culling never skins on the CPU.
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 95, 0), 135);
      }
    });
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!/EyeBlinkTop$/.test(o.name)) return;
      // Upper lids slide down over the eyeball: find "down and slightly out" in the head's axes.
      const turn = o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
      lids.push({ bone: o, rest: o.position.clone(), closed: o.position.clone().add(new THREE.Vector3(0, -1.05, 0.12).applyQuaternion(turn)) });
    });
    const { bones, place, skeleton, pose } = detachBones(meshes);
    const mixer = new THREE.AnimationMixer(bones);
    const action = (name: string, weight: number) => {
      const clip = THREE.AnimationClip.findByName(library.animations, name)!;
      const a = mixer.clipAction(clip).setEffectiveWeight(weight);
      a.time = Math.random() * clip.duration;
      return a;
    };
    return { root, meshes, place, skeleton, pose, mixer, lids, idle: action("idle", 1), walk: action("walk", 0), run: action("run", 0), sit: action("sit", 0), wave: action("wave", 0) };
  }, [model, library, images, id]);

  useLayoutEffect(() => {
    // Started here, not while building: StrictMode runs the cleanup once and then mounts again.
    const actions = [rig.idle, rig.walk, rig.run, rig.sit, rig.wave];
    for (const a of actions) {
      const at = a.time;
      a.reset().play().time = at;
    }
    // Nobody is ever drawn in the model's rest pose.
    rig.mixer.update(0);
    rig.pose();
    const me = (member.current = join(rig.root, rig.meshes));
    return () => {
      leave(me);
      member.current = null;
      for (const a of actions) a.stop();
      rig.skeleton.dispose();
    };
  }, [rig]);

  const face = look.face;
  useEffect(() => {
    if (!face) return;
    let undo: (() => void) | null = null, gone = false;
    void (async () => {
      const [{ getFace }, { inTurn, wear }] = await Promise.all([import("../face/store"), import("../face/wear")]);
      const ready = await getFace(face);
      if (ready) await inTurn(() => !gone && (undo = wear(id, rig.meshes, rig.place, rig.skeleton.bones, ready, fine ? 1024 : 512)));
    })().catch((error: unknown) => console.warn("face not shown", error));
    return () => {
      gone = true;
      undo?.();
    };
  }, [face, rig, id, fine]);

  const sitting = useRef(seated ? 1 : 0);
  const waving = useRef(0);
  const blink = useRef(1 + Math.random() * 3);

  useFrame((_, rawDt) => {
    const dt = member.current ? timeFor(member.current, Math.min(rawDt, 0.1)) : 0;
    if (dt === 0) return;
    const speed = seated ? 0 : THREE.MathUtils.clamp(motion?.current?.speed ?? 0, 0, 1);
    const sit = (sitting.current = approach(sitting.current, seated ? 1 : 0, 7, dt));
    const wantsWave = !!motion?.current?.wave && speed < 0.2;
    if (wantsWave && waving.current < 0.02) rig.wave.time = 0;
    const wave = (waving.current = approach(waving.current, wantsWave ? 1 : 0, 6, dt));

    // Standing → walking → jogging, by actual ground speed.
    const pace = PACE[sex], metres = speed * TOP_SPEED;
    const go = THREE.MathUtils.smoothstep(metres, 0.05, 0.9);
    const jog = THREE.MathUtils.smoothstep(metres, pace.walk * 1.5, pace.run * 0.95);
    const up = 1 - sit;
    rig.sit.setEffectiveWeight(sit);
    rig.idle.setEffectiveWeight(up * (1 - go) * (1 - wave) + 1e-4);
    rig.wave.setEffectiveWeight(up * (1 - go) * wave);
    rig.walk.setEffectiveWeight(up * go * (1 - jog));
    rig.run.setEffectiveWeight(up * go * jog);
    // Both gaits run at the same phase, or the legs would cross while blending.
    const walkRate = Math.max(0.5, metres / pace.walk) / rig.walk.getClip().duration, runRate = Math.max(0.5, metres / pace.run) / rig.run.getClip().duration;
    const rate = walkRate + (runRate - walkRate) * jog;
    rig.walk.setEffectiveTimeScale(rate * rig.walk.getClip().duration);
    rig.run.setEffectiveTimeScale(0);
    rig.run.time = (rig.walk.time / rig.walk.getClip().duration) * rig.run.getClip().duration;
    rig.mixer.update(dt);

    blink.current -= dt;
    if (blink.current < -0.16) blink.current = 1.6 + Math.random() * 4;
    const shut = blink.current < 0 ? Math.sin((-blink.current / 0.16) * Math.PI) : 0;
    for (const l of rig.lids) l.bone.position.lerpVectors(l.rest, l.closed, shut);
    rig.pose();

    rig.root.position.y = sit * (seatHeight - CHAIR * (SCALE / 0.01));
  });

  return <primitive object={rig.root} scale={SCALE} />;
}
