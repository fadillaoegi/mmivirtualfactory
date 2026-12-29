import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FILL } from "./lightmap";

/**
 * Photoscanned props of the realistic look (Poly Haven, CC0; prepared by `tools/props.mjs`). They
 * arrive after the floor is shown, so they live outside the static batch and its baked light and
 * are lit like everything that moves: by the zone's mean light, the environment and the key light.
 */
export type PropId = "microscope" | "glassware" | "dining-chair" | "garden-chair" | "money-tree" | "calathea" | "aloe" | "shrub" | "periwinkle" | "sorrel" | "cabinet" | "bay-lamp" | "camera";

export interface Placement {
  at: readonly [number, number, number];
  /** Turn around the vertical axis. */
  ry?: number;
  scale?: number;
}

/** The default loader fetches a model's embedded images as blobs, which the server's content security
 *  policy refuses; as plain images they are allowed. */
function plainImages(loader: GLTFLoader): void {
  loader.register((parser) => {
    (parser as unknown as { textureLoader: THREE.Loader }).textureLoader = new THREE.TextureLoader();
    return { name: "MMI_plain_images" };
  });
}

const prepared = new WeakSet<THREE.Material>();
function prepare(m: THREE.MeshStandardMaterial, foliage: boolean): void {
  if (prepared.has(m)) return;
  prepared.add(m);
  m.lightMap = FILL;
  // See-through glass would render the whole scene once more; plain transparency is enough here.
  const glass = m as THREE.MeshPhysicalMaterial;
  if (glass.transmission > 0) {
    glass.transmission = 0;
    glass.transparent = true;
    glass.opacity = 0.35;
    glass.depthWrite = false;
  }
  if (foliage) {
    // Cut-out leaves: sorted blending would draw the plants through each other.
    m.transparent = false;
    m.alphaTest = 0.4;
    m.side = THREE.DoubleSide;
    m.depthWrite = true;
  }
}

const FOLIAGE: readonly PropId[] = ["money-tree", "calathea", "shrub", "periwinkle", "sorrel"];

/** Every copy of one model, one draw call per part. */
export function Props({ id, places }: { id: PropId; places: readonly Placement[] }) {
  const { scene } = useLoader(GLTFLoader, `/props/${id}.glb`, plainImages);
  const parts = useMemo(() => {
    const out: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      prepare(o.material, FOLIAGE.includes(id));
      out.push(o);
    });
    return out;
  }, [scene, id]);
  return parts.map((p, i) => <Copies key={i} part={p} places={places} />);
}

function Copies({ part, places }: { part: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; places: readonly Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const at = new THREE.Object3D(), m = new THREE.Matrix4();
    places.forEach((p, i) => {
      at.position.set(...p.at);
      at.rotation.set(0, p.ry ?? 0, 0);
      at.scale.setScalar(p.scale ?? 1);
      at.updateMatrix();
      // The model's own transform also undoes its quantised coordinates.
      mesh.setMatrixAt(i, m.multiplyMatrices(at.matrix, part.matrixWorld));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [part, places]);
  // The geometry and material belong to the loader's cache.
  return <instancedMesh key={places.length} ref={ref} args={[part.geometry, part.material, places.length]} castShadow={!part.material.transparent} receiveShadow dispose={null} />;
}

/** Shows its children only where they can be seen from. */
export function Where({ selfPos, shown, children }: { selfPos: RefObject<{ x: number; z: number }>; shown: (me: { x: number; z: number }) => boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = shown(selfPos.current);
  });
  return <group ref={group}>{children}</group>;
}

/** The sky and city around the roof: one sharp image to the north, a small panorama for the rest. */
export function CityView() {
  const [near, all] = useMemo(() => ["city", "city-all"].map((file) => {
    const t = new THREE.TextureLoader().load(`/surfaces/${file}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }) as [THREE.Texture, THREE.Texture], []);
  useEffect(() => () => [near, all].forEach((t) => t.dispose()), [near, all]);
  const D = Math.PI / 180;
  // Seen from inside, a sphere's image is mirrored; a negative x scale turns it round again.
  // Its middle then faces north (-z).
  return (
    <group rotation={[0, -Math.PI / 2, 0]} scale={[-1, 1, 1]} userData={{ live: true }}>
      <mesh renderOrder={-3}>
        <sphereGeometry args={[300, 48, 24]} />
        <meshBasicMaterial map={all} side={THREE.BackSide} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <mesh renderOrder={-2}>
        <sphereGeometry args={[295, 64, 32, 80 * D, 200 * D, 20 * D, 100 * D]} />
        <meshBasicMaterial map={near} side={THREE.BackSide} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
