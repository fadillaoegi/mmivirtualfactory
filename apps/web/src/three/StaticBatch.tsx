import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Marks an object whose transform, visibility or material is changed at runtime (doors, conveyor
 * bottles, walls that hide). Its own geometry is never merged; its static children are merged
 * into meshes parented to it, so they still follow it.
 */
export const LIVE = Object.freeze({ live: true });

/** `?nobatch` turns batching off, for comparing frames and debugging. */
const DISABLED = typeof location !== "undefined" && new URLSearchParams(location.search).has("nobatch");

const PLAIN_MATERIALS: readonly object[] = [THREE.MeshStandardMaterial.prototype, THREE.MeshBasicMaterial.prototype, THREE.MeshPhysicalMaterial.prototype];
const ATTRIBUTES = ["position", "normal", "uv"] as const;
const CELL = 10;
const scratch = new THREE.Vector3();

/** Only plain, opaque, untextured meshes are merged; everything else keeps rendering as-is. */
function mergeable(object: THREE.Object3D): object is THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh || object instanceof THREE.SkinnedMesh) return false;
  const material = object.material as THREE.Material | THREE.Material[];
  if (Array.isArray(material) || !PLAIN_MATERIALS.includes(Object.getPrototypeOf(material))) return false;
  const m = material as THREE.MeshStandardMaterial;
  if (m.transparent || m.map || m.alphaMap || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
  if (object.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || object.geometry.morphAttributes.position) return false;
  return object.geometry.getAttribute("position") !== undefined;
}

function materialKey(m: THREE.Material): string {
  const s = m as THREE.MeshPhysicalMaterial;
  return [
    m.type,
    s.color?.getHexString(),
    s.emissive?.getHexString(),
    s.emissiveIntensity,
    s.roughness,
    s.metalness,
    s.clearcoat,
    m.side,
    m.opacity,
    m.depthWrite,
    m.depthTest,
    m.toneMapped,
    m.vertexColors,
    s.flatShading,
    s.wireframe,
    m.polygonOffset,
    m.polygonOffsetFactor,
  ].join("|");
}

/** Geometry baked into the batch root's space, reduced to the attributes every primitive shares. */
function bake(mesh: THREE.Mesh, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const source = mesh.geometry;
  const g = new THREE.BufferGeometry();
  const count = source.getAttribute("position").count;
  for (const name of ATTRIBUTES) {
    const attr = source.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (attr) g.setAttribute(name, attr.clone());
    else if (name === "uv") g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (source.index) g.setIndex(source.index.clone());
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  g.applyMatrix4(toRoot);
  return g;
}

type Batch = { merged: THREE.Mesh[]; hidden: THREE.Object3D[] };

/**
 * Merges the static meshes under `root` (stopping at LIVE objects, which get their own batch) into
 * one mesh per material. The originals stay in the scene graph, hidden, so React keeps owning them.
 */
function build(root: THREE.Object3D, batch: Batch): void {
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  const subRoots: THREE.Object3D[] = [];
  const walk = (node: THREE.Object3D) => {
    for (const child of node.children) {
      if (child.userData["batched"] || !child.visible) continue;
      if (child.userData["live"]) {
        subRoots.push(child);
        continue;
      }
      if (mergeable(child)) meshes.push(child);
      walk(child);
    }
  };
  walk(root);

  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<string, { material: THREE.Material; items: { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[] }>();
  for (const mesh of meshes) {
    const matrix = inverse.clone().multiply(mesh.matrixWorld);
    // Mirrored transforms flip the winding order; leave those meshes alone.
    if (matrix.determinant() <= 0) continue;
    // Batches are per material *and* per 10 m cell, so frustum culling and front-to-back
    // sorting still work (one floor-wide mesh would always be drawn, behind walls or not).
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const c = scratch.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(matrix);
    const key = `${materialKey(mesh.material)}@${Math.floor(c.x / CELL)},${Math.floor(c.y / CELL)},${Math.floor(c.z / CELL)}`;
    const entry = groups.get(key) ?? { material: mesh.material, items: [] };
    entry.items.push({ mesh, matrix });
    groups.set(key, entry);
  }

  for (const { material, items } of groups.values()) {
    if (items.length < 2) continue;
    let parts = items.map(({ mesh, matrix }) => bake(mesh, matrix));
    if (parts.some((g) => g.index) && parts.some((g) => !g.index)) parts = parts.map((g) => (g.index ? g.toNonIndexed() : g));
    const geometry = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    if (!geometry) continue;
    // Pivot at the batch centre: the renderer sorts opaque meshes by their origin.
    geometry.computeBoundingBox();
    const pivot = geometry.boundingBox!.getCenter(new THREE.Vector3());
    geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    geometry.computeBoundingSphere();
    const merged = new THREE.Mesh(geometry, material);
    merged.userData["batched"] = true;
    merged.position.copy(pivot);
    merged.updateMatrix();
    merged.matrixAutoUpdate = false;
    root.add(merged);
    batch.merged.push(merged);
    for (const { mesh } of items) {
      mesh.visible = false;
      batch.hidden.push(mesh);
    }
  }

  for (const sub of subRoots) build(sub, batch);
}

/**
 * Static batching for a floor: hundreds of hand-placed boxes and rods become a few dozen draw
 * calls, which is what keeps phones and integrated GPUs at a steady frame rate. Pixels are
 * unchanged — same geometry, same materials, same lights.
 */
export function StaticBatch({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const group = root.current;
    if (!group || DISABLED) return;
    const batch: Batch = { merged: [], hidden: [] };
    build(group, batch);
    return () => {
      for (const mesh of batch.merged) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      for (const mesh of batch.hidden) mesh.visible = true;
    };
  }, []);
  return <group ref={root}>{children}</group>;
}

/**
 * Renders its children (including their lights) only while `shown(selfPos)` holds — for rooms
 * that are fully hidden behind walls until the guest walks up. Every point light in view is paid
 * for by every lit pixel, so a closed-off warehouse should not light the lobby's shaders.
 * Shaders for the "shown" light setup are compiled up front so opening the door never hitches.
 */
export function Reveal({ selfPos, shown, children }: { selfPos: RefObject<{ x: number; z: number }>; shown: (me: { x: number; z: number }) => boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const g = group.current;
      if (!g || g.visible) return;
      g.visible = true;
      try {
        gl.compile(scene, camera);
      } finally {
        g.visible = shown(selfPos.current);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);
  useFrame(() => {
    if (group.current) group.current.visible = shown(selfPos.current);
  });
  return (
    <group ref={group} userData={LIVE}>
      {children}
    </group>
  );
}
