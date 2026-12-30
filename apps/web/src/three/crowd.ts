import * as THREE from "three";

/**
 * Keeps a full room affordable. The people nearest to the camera always get everything; further ones
 * move at a lower rate, stop casting a real-time shadow (the soft contact shadow stays) and are left
 * out of the floor's reflection. Up to `FULL` people in the room nothing changes at all.
 */
const FULL = 12;
const HALF = 24;
/** People who are not in the reflection live on this layer; the main camera sees it, the mirror's does not. */
export const CROWD_LAYER = 1;
const RESORT_S = 0.3;

export interface Member {
  root: THREE.Object3D;
  meshes: readonly THREE.Object3D[];
  /** Frames between two animation steps: 1 = every frame. */
  every: number;
  /** Outside the picture: only animate now and then. */
  hidden: boolean;
  /** Spreads the skipped frames so not everybody moves on the same one. */
  turn: number;
  /** Time not yet animated. */
  owed: number;
  distance: number;
}

const members = new Set<Member>();
let turns = 0;
let sortedAt = -Infinity;
let frame = 0;

export function join(root: THREE.Object3D, meshes: readonly THREE.Object3D[]): Member {
  const m: Member = { root, meshes, every: 1, hidden: false, turn: turns++, owed: 0, distance: 0 };
  members.add(m);
  sortedAt = -Infinity;
  return m;
}
export function leave(m: Member): void {
  members.delete(m);
}

const frustum = new THREE.Frustum();
const matrix = new THREE.Matrix4();
const sphere = new THREE.Sphere(new THREE.Vector3(), 1.6);

/** Once per frame, before the people animate. */
export function direct(camera: THREE.Camera, now: number): void {
  frame += 1;
  if (now - sortedAt < RESORT_S && now >= sortedAt) return;
  sortedAt = now;
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const crowded = members.size > FULL;
  for (const m of members) {
    m.root.getWorldPosition(sphere.center);
    sphere.center.y += 0.95;
    m.distance = sphere.center.distanceTo(camera.position);
    m.hidden = crowded && !frustum.intersectsSphere(sphere);
  }
  // People in the picture come first, then the nearest.
  const order = [...members].sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.distance - b.distance);
  order.forEach((m, rank) => {
    m.every = m.hidden ? 15 : rank < FULL ? 1 : rank < HALF ? 2 : 3;
    const full = rank < FULL && !m.hidden;
    for (const mesh of m.meshes) {
      // Someone just out of the picture can still throw a shadow into it.
      mesh.castShadow = full || (m.hidden && m.distance < 6);
      mesh.layers.set(full || !crowded ? 0 : CROWD_LAYER);
    }
  });
}

/** Seconds to animate now, or 0 to skip this frame. */
export function timeFor(m: Member, dt: number): number {
  m.owed += dt;
  if (m.every > 1 && (frame + m.turn) % m.every !== 0) return 0;
  const t = Math.min(m.owed, 0.3);
  m.owed = 0;
  return t;
}
