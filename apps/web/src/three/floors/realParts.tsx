import { FLOOR_BOUNDS } from "@mmivf/shared";
import type { ReactNode } from "react";
import * as THREE from "three";
import { KeyLight } from "../KeyLight";
import { SelfEnvironment } from "../SelfEnvironment";
import { Surface, type SurfaceKind } from "../surfaces";

/** Building blocks shared by the realistic versions of the rooms. */
export type V3 = [number, number, number];
export type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
export const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

interface Look { color?: string; roughness?: number; metalness?: number; surface?: SurfaceKind }
export const STAINLESS: Look = { color: "#d3d7da", roughness: 0.26, metalness: 0.92, surface: "steel" };
export const DARK_METAL: Look = { color: "#2a2d30", roughness: 0.42, metalness: 0.7 };
export const RUBBER: Look = { color: "#17181a", roughness: 0.92 };

function Paint({ color = "#cccccc", roughness = 0.6, metalness = 0, surface }: Look) {
  return surface ? <Surface kind={surface} color={color} roughness={roughness} metalness={metalness} /> : <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />;
}

export function Box({ at, size, rot, ...look }: { at: V3; size: V3; rot?: V3 } & Look) {
  return (
    <mesh position={at} rotation={rot}>
      <boxGeometry args={size} />
      <Paint {...look} />
    </mesh>
  );
}

/** Upright cylinder; `axis` lays it along x or z. */
export function Tube({ at, r, top = r, h, axis = "y", rot, sides = 20, ...look }: { at: V3; r: number; top?: number; h: number; axis?: "x" | "y" | "z"; rot?: V3; sides?: number } & Look) {
  return (
    <mesh position={at} rotation={rot ?? (axis === "x" ? [0, 0, Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0])}>
      <cylinderGeometry args={[top, r, h, sides]} />
      <Paint {...look} />
    </mesh>
  );
}

/** A rod between two points. */
export function Bar({ from, to, r = 0.02, ...look }: { from: V3; to: V3; r?: number } & Look) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return (
    <mesh position={a.add(b).multiplyScalar(0.5)} quaternion={q}>
      <cylinderGeometry args={[r, r, d.length(), 8]} />
      <Paint {...look} />
    </mesh>
  );
}

/** A lit rectangle in the ceiling: what the guest sees plus the light the bake reads. */
export function CeilingPanel({ at, w, d, power, color = "#f6f8ff" }: { at: V3; w: number; d: number; power: number; color?: string }) {
  return (
    <group position={at}>
      <rectAreaLight position={[0, -0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} width={w} height={d} intensity={power} color={color} />
      <mesh>
        <boxGeometry args={[w, 0.03, d]} />
        <meshStandardMaterial color="#ffffff" emissive={color} emissiveIntensity={1.6} />
      </mesh>
      {[-1, 1].map((s) => <Box key={s} at={[s * (w / 2 + 0.02), 0, 0]} size={[0.035, 0.05, d + 0.07]} color="#e6e8e8" roughness={0.4} />)}
    </group>
  );
}

/** Light for things that move, and the room's own reflections. The lamps themselves are baked. */
export function RoomLight({ selfPos, at, sun = 0.75, mirror = 0.6 }: { selfPos: React.RefObject<{ x: number; z: number }>; at: V3; sun?: number; mirror?: number }) {
  return (
    <>
      <ambientLight intensity={0.12} color="#f4f7ff" />
      <KeyLight from={[-2.5, 11, 4]} intensity={sun} color="#ffffff" selfPos={selfPos} softness={5} />
      <SelfEnvironment at={at} intensity={mirror} />
    </>
  );
}

/** How far floors, side walls and ceilings run on behind the camera, which stands south of the guest. */
const SOUTH = 21;

/** Walls, floor and ceiling of floors 2 and 3, seen from inside. */
export function RealShell({ height, wall, floor, northGap, ceiling, children }: {
  height: number;
  wall: string;
  floor: ReactNode;
  northGap?: { minX: number; maxX: number };
  ceiling: ReactNode;
  children?: ReactNode;
}) {
  const { minX, maxX, minZ } = FLOOR_BOUNDS;
  const north = northGap ? [[minX - 0.5, northGap.minX], [northGap.maxX, maxX + 0.5]] : [[minX - 0.5, maxX + 0.5]];
  const long = SOUTH - minZ;
  return (
    <group>
      {floor}
      {(north as [number, number][]).map(([a, b]) => (
        <group key={a}>
          <Box at={[(a + b) / 2, height / 2, minZ - 0.25]} size={[b - a, height, 0.5]} color={wall} roughness={0.85} surface="photo-plaster" />
          <Box at={[(a + b) / 2, 0.06, minZ + 0.012]} size={[b - a, 0.12, 0.024]} color="#4a4f52" roughness={0.5} />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box at={[s * (maxX + 0.25), height / 2, minZ + long / 2]} size={[0.5, height, long]} color={wall} roughness={0.85} surface="photo-plaster" />
          <Box at={[s * (maxX - 0.012), 0.06, minZ + long / 2]} size={[0.024, 0.12, long]} color="#4a4f52" roughness={0.5} />
        </group>
      ))}
      {ceiling}
      {children}
    </group>
  );
}
/** Middle and length of everything that runs from the north wall to behind the camera. */
export const RUN = { z: (FLOOR_BOUNDS.minZ + SOUTH) / 2, d: SOUTH - FLOOR_BOUNDS.minZ, w: FLOOR_BOUNDS.maxX - FLOOR_BOUNDS.minX } as const;
