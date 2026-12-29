import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { getLogoTexture } from "../Avatar";
import { Leaves } from "../foliage";
import { Surface, type SurfaceKind } from "../surfaces";

type V3 = [number, number, number];

/** Box with softened edges: real furniture catches a line of light there. */
export function Soft({ at, size, radius = 0.02, color, surface, roughness = 0.6, metalness = 0, rotation }: {
  at: V3; size: V3; radius?: number; color: string; surface?: SurfaceKind; roughness?: number; metalness?: number; rotation?: V3;
}) {
  const [w, h, d] = size;
  const geometry = useMemo(() => new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), [w, h, d, radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh position={at} rotation={rotation} geometry={geometry}>
      {surface ? <Surface kind={surface} color={color} roughness={roughness} metalness={metalness} /> : <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />}
    </mesh>
  );
}

function Tube({ at, radius, top = radius, height, color, roughness = 0.4, metalness = 0, surface }: { at: V3; radius: number; top?: number; height: number; color: string; roughness?: number; metalness?: number; surface?: SurfaceKind }) {
  return (
    <mesh position={at}>
      <cylinderGeometry args={[top, radius, height, 24]} />
      {surface ? <Surface kind={surface} color={color} roughness={roughness} /> : <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />}
    </mesh>
  );
}

/** Upholstered tub chair on slim metal legs. */
export function RealChair({ at, rotation }: { at: V3; rotation: number }) {
  const shell = "#8f8a7e";
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.56, 0.46, 0.2, 32]} />
        <Surface kind="photo-leather" color={shell} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.62, 0.02]} scale={[0.5, 0.1, 0.5]}>
        <sphereGeometry args={[1, 28, 14]} />
        <Surface kind="photo-leather" color="#a39d90" roughness={0.65} />
      </mesh>
      {/* padded back: an outer shell, an inner lining and a rolled rim between them */}
      {([[0.6, 0.56], [0.52, 0.48]] as const).map(([top, bottom], i) => (
        <mesh key={i} position={[0, 0.8, 0]}>
          <cylinderGeometry args={[top, bottom, 0.46, 32, 1, true, Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color={i ? "#a39d90" : shell} roughness={0.68} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, 1.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.56, 0.042, 10, 36, Math.PI]} />
        <Surface kind="photo-leather" color={shell} roughness={0.65} />
      </mesh>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.545, 0.8, 0]} rotation={[0, 0, x * -0.08]}>
          <capsuleGeometry args={[0.042, 0.42, 4, 10]} />
          <Surface kind="photo-leather" color={shell} roughness={0.65} />
        </mesh>
      ))}
      {[-1, 1].map((x) => [-1, 1].map((z) => (
        <mesh key={`${x}${z}`} position={[x * 0.35, 0.21, z * 0.35]} rotation={[z * 0.12, 0, x * -0.12]}>
          <cylinderGeometry args={[0.018, 0.012, 0.42, 10]} />
          <meshStandardMaterial color="#1b1d1c" roughness={0.35} metalness={0.8} />
        </mesh>
      )))}
    </group>
  );
}

/** Round walnut table with a turned edge on a cast pedestal, standing on a woven rug. */
export function RealTable() {
  return (
    <group>
      <Tube at={[0, 0.006, 0]} radius={2.35} height={0.014} color="#4b4d47" roughness={0.98} surface="plaster" />
      <Tube at={[0, 1.012, 0]} radius={1.32} top={1.35} height={0.05} color="#7a5b43" roughness={0.5} surface="photo-walnut" />
      <mesh position={[0, 1.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.335, 0.024, 8, 64]} />
        <meshStandardMaterial color="#4d3828" roughness={0.45} />
      </mesh>
      <Tube at={[0, 0.52, 0]} radius={0.1} top={0.075} height={0.95} color="#232524" roughness={0.38} metalness={0.7} />
      <Tube at={[0, 0.05, 0]} radius={0.58} top={0.54} height={0.06} color="#232524" roughness={0.38} metalness={0.7} />
    </group>
  );
}

/** Flowers and foliage in a ceramic pot. */
function Pot({ at, size = 1, seed }: { at: V3; size?: number; seed: number }) {
  return (
    <group position={at} scale={size}>
      <Tube at={[0, 0.32, 0]} radius={0.24} top={0.34} height={0.64} color="#d8d5cb" roughness={0.45} surface="photo-plaster" />
      <Tube at={[0, 0.63, 0]} radius={0.3} height={0.03} color="#2b211a" roughness={1} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.sin(i * 2.1) * 0.08, 1, Math.cos(i * 2.1) * 0.08]} rotation={[Math.cos(i * 2.1) * 0.14, 0, -Math.sin(i * 2.1) * 0.14]}>
          <cylinderGeometry args={[0.012, 0.02, 0.8, 6]} />
          <meshStandardMaterial color="#4a3b2a" roughness={0.95} />
        </mesh>
      ))}
      <Leaves kind="ovate" position={[0, 1.5, 0]} radius={[0.42, 0.52, 0.42]} count={60} size={0.44} seed={seed} color="#7f9a68" />
      <Leaves kind="ovate" position={[0, 1.2, 0]} radius={[0.34, 0.36, 0.34]} count={26} size={0.4} seed={seed + 5} color="#5f7d4f" />
    </group>
  );
}

function Monitor({ at, rotation = 0 }: { at: V3; rotation?: number }) {
  const metal = { color: "#1b1d1f", roughness: 0.35, metalness: 0.5 };
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <Soft at={[0, 0.32, 0]} size={[0.62, 0.37, 0.03]} radius={0.012} {...metal} />
      <Soft at={[0, 0.3, 0.025]} size={[0.24, 0.2, 0.03]} radius={0.012} {...metal} />
      <Soft at={[0, 0.12, 0.03]} size={[0.05, 0.24, 0.025]} radius={0.01} color="#8c8f90" roughness={0.3} metalness={0.9} />
      <Soft at={[0, 0.008, 0.03]} size={[0.26, 0.016, 0.18]} radius={0.007} color="#8c8f90" roughness={0.3} metalness={0.9} />
      <mesh position={[0, 0.33, 0.0415]}>
        <circleGeometry args={[0.035, 24]} />
        <meshStandardMaterial map={getLogoTexture()} transparent roughness={0.5} />
      </mesh>
    </group>
  );
}

/** The small things a working lobby has. They only decorate: nothing here affects collisions. */
export function LobbyDetails() {
  const steel = { color: "#a9aca9", roughness: 0.28, metalness: 0.95 };
  return (
    <group>
      {/* reception desk, top at 0.9 m */}
      <Monitor at={[-0.35, 0.9, -7.05]} rotation={0.12} />
      <Monitor at={[2.75, 0.9, -7.05]} rotation={-0.12} />
      <group position={[-1.15, 0.9, -6.75]}>
        <Soft at={[0, 0.03, 0]} size={[0.2, 0.05, 0.22]} radius={0.015} color="#202224" roughness={0.45} />
        <Soft at={[-0.06, 0.07, 0]} size={[0.05, 0.035, 0.22]} radius={0.015} color="#2b2d2f" roughness={0.4} />
      </group>
      <group position={[3.35, 0.9, -6.7]}>
        <Tube at={[0, 0.14, 0]} radius={0.075} top={0.06} height={0.28} color="#39443a" roughness={0.18} />
        <Leaves kind="ovate" position={[0, 0.48, 0]} radius={[0.2, 0.22, 0.2]} count={26} size={0.24} seed={71} color="#87a06d" />
      </group>
      {/* brochures */}
      {[0, 1, 2].map((i) => <Soft key={i} at={[-3 + i * 0.17, 1, -6.5]} size={[0.13, 0.19, 0.02]} radius={0.004} rotation={[-0.25, 0, 0]} color={["#f0eee6", "#4d6620", "#c9b98a"][i]!} roughness={0.5} />)}
      <Soft at={[-2.83, 0.93, -6.48]} size={[0.56, 0.06, 0.09]} radius={0.01} {...steel} />
      {/* light line under the plinth's edge */}
      <mesh position={[0, 0.103, -6.2]}>
        <boxGeometry args={[7.2, 0.012, 0.02]} />
        <meshStandardMaterial color="#ffe9c4" emissive="#ffdca8" emissiveIntensity={3} />
      </mesh>
      {/* large plants at the foot of the planted columns, where guests can't walk */}
      {([[-15.2, 3], [15.2, 11]] as const).map(([x, seed]) => <Pot key={seed} at={[x, 0, -5.75]} size={1.25} seed={seed} />)}
      {/* fire extinguisher and its sign on the corridor post */}
      <group position={[5.38, 0, -8.86]}>
        <Tube at={[0, 0.78, 0.02]} radius={0.075} height={0.46} color="#a51d1a" roughness={0.3} />
        <Tube at={[0, 1.04, 0.02]} radius={0.03} height={0.08} color="#1b1b1b" />
        <Soft at={[0, 1.42, -0.05]} size={[0.2, 0.2, 0.012]} radius={0.004} color="#b3221d" roughness={0.45} />
      </group>
      {/* skirting and wall plates on the lift block */}
      <Soft at={[-11.5, 0.07, -5.86]} size={[8.2, 0.14, 0.05]} radius={0.008} color="#33373a" roughness={0.4} metalness={0.4} />
      {[-10.05, -7.75].map((x) => <Soft key={x} at={[x, 1.25, -5.88]} size={[0.09, 0.14, 0.02]} radius={0.008} color="#e9e8e2" roughness={0.4} />)}
      {/* cameras and sprinklers */}
      {([[6.6, 4.4, -9.1], [-8, 4.26, -5.6], [13, 4.4, -9.1]] as const).map(([x, y, z]) => (
        <group key={x} position={[x, y, z]}>
          <Tube at={[0, 0, 0]} radius={0.085} height={0.05} color="#e8e7e2" />
          <mesh position={[0, -0.03, 0]}>
            <sphereGeometry args={[0.062, 16, 10]} />
            <meshStandardMaterial color="#0d0e10" roughness={0.08} metalness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
