import { ANNEX } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import * as THREE from "three";
import { TOGGLED } from "../StaticBatch";
import { Sign } from "../Building";
import { Surface } from "../surfaces";
import { Bar, Box, CeilingPanel, center, Tube } from "./realParts";
import { Carton, Pallet, PalletLoad, Racking, RealDoor, RealForklift } from "./realWarehouse";

/** Realistic service corridor and warehouse; same plan and collision as `LobbyAnnex`. */
type Me = RefObject<{ x: number; z: number }>;
const DOOR_X = (ANNEX.door.minX + ANNEX.door.maxX) / 2;
/** Past here the camera stands where the corridor is, so its walls step aside. */
const INSIDE = ANNEX.gudang.maxZ - 0.9;
const WALL = "#e2e0d8";

export function RealCorridor({ selfPos }: { selfPos: Me }) {
  const b = ANNEX.corridor, c = center(b), h = ANNEX.corridorHeight;
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = selfPos.current.z > INSIDE;
  });
  return (
    <group ref={group} userData={TOGGLED}>
      <Box at={[c.x, 0, c.z]} size={[c.w, 0.02, c.d]} color="#c9cbc6" roughness={0.42} surface="photo-epoxy" />
      {[b.minX - 0.1, b.maxX + 0.1].map((x) => <Box key={x} at={[x, h / 2, c.z]} size={[0.2, h, c.d]} color={WALL} roughness={0.8} surface="photo-plaster" />)}
      {[b.minX + 0.01, b.maxX - 0.01].map((x) => <Box key={x} at={[x, 0.065, c.z]} size={[0.02, 0.13, c.d]} color="#3a3e3f" roughness={0.5} />)}
      <Box at={[c.x, h + 0.06, c.z - 0.2]} size={[c.w + 0.4, 0.12, c.d - 0.4]} color="#eeeee9" roughness={0.95} />
      {/* ceiling grid: tiles in thin metal rails */}
      {[-0.9, 0.9].map((x) => <Box key={x} at={[c.x + x, h - 0.003, c.z - 0.2]} size={[0.024, 0.008, c.d - 0.4]} color="#d2d3cf" />)}
      {Array.from({ length: 10 }, (_, i) => <Box key={i} at={[c.x, h - 0.003, b.maxZ - 0.9 - i * 1.2]} size={[c.w, 0.008, 0.024]} color="#d2d3cf" />)}
      {[-13.7, -17.3, -20.9].map((z) => <CeilingPanel key={z} at={[c.x, h - 0.015, z]} w={0.6} d={1.18} power={17} color="#fff6e8" />)}
      {ANNEX.roomDoors.map((d, i) => (
        <group key={`${d.side}:${d.z}`} position={[d.side === -1 ? b.minX : b.maxX, 0, d.z]}>
          <RealDoor side={d.side} />
          {/* number flag across the corridor so it reads while walking north */}
          <Box at={[d.side * -0.19, 2.46, 0]} size={[0.38, 0.22, 0.018]} color="#2c2f2e" roughness={0.4} />
          <Sign text={`10${i + 1}`} position={[d.side * -0.19, 2.46, 0.011]} width={0.36} height={0.2} color="#f0ede2" px={260} />
        </group>
      ))}
    </group>
  );
}

export function RealGudang({ selfPos }: { selfPos: Me }) {
  const b = ANNEX.gudang, g = center(b), h = ANNEX.gudangHeight, south = b.maxZ;
  const southWall = useRef<THREE.Group>(null);
  useFrame(() => {
    if (southWall.current) southWall.current.visible = selfPos.current.z > INSIDE;
  });
  const crates = center(ANNEX.crates), pallets = center(ANNEX.pallets);
  return (
    <group>
      <Box at={[g.x, 0, g.z]} size={[g.w, 0.02, g.d]} color="#b9b8b2" roughness={0.62} surface="photo-concrete" />
      {/* worn yellow aisle markings */}
      {[2.4, 7.0, 10.8].map((x) => <mesh key={x} position={[x, 0.0135, -29.5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.09, 8.6]} /><Surface kind="photo-concrete" color="#e0aa2c" roughness={0.6} /></mesh>)}
      <mesh position={[6.2, 0.0135, -25.1]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[14.5, 0.09]} /><Surface kind="photo-concrete" color="#e0aa2c" roughness={0.6} /></mesh>
      <group userData={TOGGLED} ref={southWall}>
        <Box at={[(b.minX + ANNEX.corridor.minX) / 2, h / 2, south - 0.1]} size={[ANNEX.corridor.minX - b.minX, h, 0.2]} color="#c6c8c5" surface="photo-sheet" />
        <Box at={[(ANNEX.corridor.maxX + b.maxX) / 2, h / 2, south - 0.1]} size={[b.maxX - ANNEX.corridor.maxX, h, 0.2]} color="#c6c8c5" surface="photo-sheet" />
        <Box at={[DOOR_X, (3.2 + h) / 2, south - 0.1]} size={[ANNEX.corridor.maxX - ANNEX.corridor.minX, h - 3.2, 0.2]} color="#c6c8c5" surface="photo-sheet" />
        <Box at={[DOOR_X, 2.9, south + 0.03]} size={[1.9, 0.46, 0.05]} color="#2c2f2e" roughness={0.45} />
        <Sign text="GUDANG" position={[DOOR_X, 2.9, south + 0.06]} width={1.7} height={0.42} color="#f2efe2" px={150} />
      </group>
      {[b.minX - 0.1, b.maxX + 0.1].map((x) => <Box key={x} at={[x, h / 2, g.z]} size={[0.2, h, g.d]} color="#c6c8c5" roughness={0.55} surface="photo-sheet" />)}
      <Box at={[g.x, h / 2, b.minZ - 0.1]} size={[g.w + 0.4, h, 0.2]} color="#c6c8c5" roughness={0.55} surface="photo-sheet" />
      {/* concrete plinth with a rounded cap */}
      {[b.minX + 0.05, b.maxX - 0.05].map((x) => <Box key={x} at={[x, 0.6, g.z]} size={[0.1, 1.2, g.d]} color="#a3a29b" surface="photo-cement" roughness={0.85} />)}
      <Box at={[g.x, 0.6, b.minZ + 0.05]} size={[g.w, 1.2, 0.1]} color="#a3a29b" surface="photo-cement" roughness={0.85} />
      {/* steel portal columns */}
      {[b.minX + 0.16, 2.4, 7.1, 11.6, b.maxX - 0.16].map((x) => (
        <group key={x} position={[x, 0, b.minZ + 0.2]}>
          <Box at={[0, h / 2, 0]} size={[0.02, h, 0.2]} color="#6f7677" roughness={0.5} metalness={0.3} />
          {[-0.09, 0.09].map((z) => <Box key={z} at={[0, h / 2, z]} size={[0.18, h, 0.025]} color="#6f7677" roughness={0.5} metalness={0.3} />)}
        </group>
      ))}
      <Box at={[g.x, 4.7, b.minZ + 0.33]} size={[6.8, 0.95, 0.06]} color="#26292a" roughness={0.4} />
      <Sign text="GUDANG · WAREHOUSE" position={[g.x, 4.7, b.minZ + 0.37]} width={6.4} height={0.75} color="#f2e9cf" px={96} />
      {/* roof sheet, purlins and trusses */}
      <Box at={[g.x, h + 0.07, g.z]} size={[g.w + 0.4, 0.14, g.d + 0.4]} color="#8e9493" roughness={0.6} surface="photo-sheet" />
      {Array.from({ length: 8 }, (_, i) => <Box key={i} at={[b.minX + 1.1 + i * 2.1, h - 0.06, g.z]} size={[0.07, 0.12, g.d]} color="#7b8283" roughness={0.5} metalness={0.4} />)}
      {[-25.5, -28.6, -31.7].map((z) => (
        <group key={z}>
          {[h - 0.17, h - 0.85].map((y) => <Box key={y} at={[g.x, y, z]} size={[g.w, 0.09, 0.09]} color="#6f7677" roughness={0.5} metalness={0.4} />)}
          {Array.from({ length: 14 }, (_, i) => {
            const x0 = b.minX + (g.w / 14) * i, x1 = x0 + g.w / 14;
            return <Bar key={i} from={[x0, i % 2 ? h - 0.17 : h - 0.85, z]} to={[x1, i % 2 ? h - 0.85 : h - 0.17, z]} r={0.024} color="#6f7677" roughness={0.5} metalness={0.4} />;
          })}
        </group>
      ))}
      {/* the lamps themselves are `bay-lamp` props; the bake reads these */}
      {([[2, -25.3], [11, -25.3], [2, -32.4], [11, -32.4]] as const).map(([x, z]) => (
        <group key={`${x}:${z}`}>
          <pointLight position={[x, h - 2.35, z]} intensity={30} distance={14} decay={1.7} color="#fff1d8" />
          <Tube at={[x, h - 2.17, z]} r={0.2} h={0.012} color="#fff6e6" />
        </group>
      ))}
      <rectAreaLight position={[g.x, h - 0.1, g.z]} rotation={[-Math.PI / 2, 0, 0]} width={15} height={8.6} intensity={0.5} color="#f0f3f6" />
      {ANNEX.racks.map((r, i) => <Racking key={i} box={r} levels={[1.5, 3.0]} upright="#33507d" beam="#d56a24" seed={31 + i * 17} />)}
      <RealForklift at={[ANNEX.forklift.x, 0, ANNEX.forklift.z]} ry={Math.PI / 2} paint="#dba21f" />
      {[0, 0.145, 0.29, 0.435].map((y, i) => <Pallet key={y} at={[pallets.x, y, pallets.z]} w={1.9} d={1.25} ry={i % 2 ? 0.02 : -0.015} />)}
      <PalletLoad at={[crates.x - 0.62, 0.01, crates.z - 0.75]} w={1.15} d={1.1} layers={4} seed={5} />
      <PalletLoad at={[crates.x + 0.66, 0.01, crates.z - 0.8]} w={1.15} d={1.1} layers={3} seed={9} ry={0.04} />
      <PalletLoad at={[crates.x + 0.6, 0.01, crates.z + 0.7]} w={1.15} d={1.1} layers={2} seed={14} ry={-0.05} />
      <Carton at={[crates.x - 0.7, 0.29, crates.z + 0.55]} size={[0.7, 0.55, 0.6]} tone={1} ry={0.12} />
      <Carton at={[crates.x - 0.66, 0.77, crates.z + 0.52]} size={[0.5, 0.4, 0.46]} tone={2} ry={-0.2} />
    </group>
  );
}
