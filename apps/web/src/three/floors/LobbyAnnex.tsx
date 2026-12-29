import { ANNEX } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { LIVE, Reveal, TOGGLED } from "../StaticBatch";
import { Sign } from "../Building";
import { setFill, zone } from "../lightmap";
import { REALISTIC } from "../realistic";
import { RealCorridor, RealGudang } from "./RealAnnex";
import { Surface, type SurfaceKind } from "../surfaces";

type V3 = [number, number, number];
type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

function B({ at, size, color, roughness = 0.8, metalness = 0, surface }: { at: V3; size: V3; color: string; roughness?: number; metalness?: number; surface?: SurfaceKind }) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      {surface ? <Surface kind={surface} color={color} roughness={roughness} metalness={metalness} /> : <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />}
    </mesh>
  );
}

/** Seeded random keeps the cardboard stacks identical between renders and visitors. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const DOOR_X = (ANNEX.door.minX + ANNEX.door.maxX) / 2;

/** The door starts sliding 2.8 m away; reveal a little earlier so the gap never shows a void. */
const nearAnnex = (me: { x: number; z: number }) => me.z < -7.6 && Math.abs(me.x - DOOR_X) < 6;

/** Double service door in the lobby's north wall; slides open when a guest walks up. */
export function ServiceDoor({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const open = useRef(0);
  const half = (ANNEX.door.maxX - ANNEX.door.minX) / 4;
  useFrame((_, dt) => {
    const me = selfPos.current;
    // Stays open until the follow camera has come through as well, or it would hide the guest.
    const near = me ? Math.hypot(me.x - DOOR_X, me.z - -10.9) < 2.8 || (me.z < -11 && me.z > -18.2) : false;
    open.current += ((near ? 1 : 0) - open.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 6));
    const slide = open.current * half * 1.9;
    if (left.current) left.current.position.x = -half - slide;
    if (right.current) right.current.position.x = half + slide;
  });
  return (
    <group position={[DOOR_X, 0, -10.82]}>
      {/* frame: two jambs and a header, open to the corridor behind */}
      {[-1.09, 1.09].map((x) => (
        <B key={x} at={[x, 1.95, -0.11]} size={[0.27, 3.9, 0.12]} color="#77766a" />
      ))}
      <B at={[0, 3.75, -0.11]} size={[1.91, 0.3, 0.12]} color="#77766a" />
      {[left, right].map((ref, i) => (
        <mesh key={i} userData={LIVE} ref={ref} position={[i === 0 ? -half : half, 1.82, 0]}>
          <boxGeometry args={[half * 2 - 0.01, 3.6, 0.07]} />
          <meshStandardMaterial color="#242a29" roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/** One decorative corridor door; the rooms behind them arrive later. */
function RoomDoor({ side, z, label }: { side: -1 | 1; z: number; label: string }) {
  const x = side === -1 ? ANNEX.corridor.minX : ANNEX.corridor.maxX;
  return (
    <group position={[x, 0, z]}>
      <B at={[side * -0.06, 1.18, 0]} size={[0.05, 2.36, 1.32]} color="#8d887a" />
      <B at={[side * -0.09, 1.12, 0]} size={[0.05, 2.24, 1.14]} color="#6f5b44" roughness={0.6} surface="wood" />
      <B at={[side * -0.13, 1.05, 0.38]} size={[0.03, 0.26, 0.05]} color="#b9b3a0" metalness={0.5} roughness={0.3} />
      {/* Number flag perpendicular to the wall so it reads while walking north. */}
      <Sign text={label} position={[side * -0.38, 2.52, 0]} width={0.56} height={0.28} color="#ece7d6" background="#2c2f2e" px={220} />
    </group>
  );
}

/** Service corridor from the lobby door to the warehouse, lined with future-room doors. */
function Corridor() {
  const c = center(ANNEX.corridor);
  const h = ANNEX.corridorHeight;
  return (
    <group>
      <B at={[c.x, 0.005, c.z]} size={[c.w, 0.01, c.d]} color="#d6d4cb" roughness={0.5} surface="epoxy" />
      <B at={[ANNEX.corridor.minX - 0.1, h / 2, c.z]} size={[0.2, h, c.d]} color="#dfdcd2" surface="plaster" />
      <B at={[ANNEX.corridor.maxX + 0.1, h / 2, c.z]} size={[0.2, h, c.d]} color="#dfdcd2" surface="plaster" />
      {[ANNEX.corridor.minX + 0.015, ANNEX.corridor.maxX - 0.015].map((x) => (
        <B key={x} at={[x, 0.09, c.z]} size={[0.03, 0.18, c.d]} color="#2c2f2e" />
      ))}
      <B at={[c.x, h + 0.06, c.z - 0.2]} size={[c.w + 0.4, 0.12, c.d - 0.4]} color="#eceade" />
      {[-13.5, -17, -20.5].map((z) => (
        <group key={z}>
          <mesh position={[c.x, h - 0.01, z]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.5, 2.2]} />
            <meshBasicMaterial color="#fff8e0" toneMapped={false} />
          </mesh>
          <pointLight position={[c.x, h - 0.4, z]} intensity={5} distance={6} color="#fff2d8" />
        </group>
      ))}
      {ANNEX.roomDoors.map((d, i) => (
        <RoomDoor key={`${d.side}:${d.z}`} side={d.side} z={d.z} label={`10${i + 1}`} />
      ))}
    </group>
  );
}

/** Pallet rack: orange uprights, steel decks, seeded cardboard boxes on two levels. */
function Rack({ box, seed }: { box: BoxDef; seed: number }) {
  const c = center(box);
  // The rack runs along its longer side; cartons line up along that axis.
  const along = c.w >= c.d;
  const len = along ? c.w : c.d;
  const across = along ? c.d : c.w;
  const at = (u: number, y: number): V3 => (along ? [u, y, 0] : [0, y, u]);
  const cartons = useMemo(() => {
    const r = random(seed);
    const out: { u: number; y: number; w: number; h: number; d: number; color: string }[] = [];
    for (const level of [0.06, 1.46]) {
      let u = -len / 2 + 0.3;
      while (u < len / 2 - 0.5) {
        const w = 0.5 + r() * 0.5;
        if (r() > 0.18) {
          const h = 0.45 + r() * 0.5;
          out.push({ u: u + w / 2, y: level + h / 2, w, h, d: 0.55 + r() * 0.25, color: ["#c89f6d", "#b78d5c", "#d2ab79"][Math.floor(r() * 3)] as string });
        }
        u += w + 0.08;
      }
    }
    return out;
  }, [len, seed]);
  return (
    <group position={[c.x, 0, c.z]}>
      {[-len / 2 + 0.05, 0, len / 2 - 0.05].map((u) =>
        [-across / 2 + 0.05, across / 2 - 0.05].map((v) => (
          <B key={`${u}:${v}`} at={along ? [u, 1.4, v] : [v, 1.4, u]} size={[0.1, 2.8, 0.1]} color="#cf6b2a" roughness={0.5} />
        )),
      )}
      {[1.4, 2.8].map((y) => (
        <B key={y} at={[0, y, 0]} size={[c.w, 0.09, c.d]} color="#3f464b" roughness={0.55} metalness={0.3} />
      ))}
      {cartons.map((b, i) => (
        <B key={i} at={at(b.u, b.y)} size={along ? [b.w, b.h, b.d] : [b.d, b.h, b.w]} color={b.color} roughness={0.9} surface="cardboard" />
      ))}
    </group>
  );
}

function Forklift() {
  const f = ANNEX.forklift;
  return (
    <group position={[f.x, 0, f.z]} rotation={[0, Math.PI / 2, 0]}>
      <B at={[0, 0.62, 0.1]} size={[1.05, 0.75, 1.5]} color="#e8a020" roughness={0.5} />
      <B at={[0, 1.08, 0.55]} size={[0.9, 0.35, 0.5]} color="#2c2f2e" />
      {[-0.42, 0.42].map((x) => (
        <B key={x} at={[x, 1.7, 0.35]} size={[0.07, 1.3, 0.07]} color="#3a3d3c" />
      ))}
      <B at={[0, 2.32, 0.1]} size={[1.0, 0.08, 1.1]} color="#3a3d3c" />
      {[-0.28, 0.28].map((x) => (
        <group key={x}>
          <B at={[x, 1.25, -0.82]} size={[0.09, 2.2, 0.09]} color="#4b4f4d" metalness={0.4} roughness={0.35} />
          <B at={[x, 0.08, -1.3]} size={[0.14, 0.06, 0.95]} color="#555957" metalness={0.4} roughness={0.35} />
        </group>
      ))}
      {[-0.5, 0.5].map((x) =>
        [-0.45, 0.65].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.26, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.26, 0.26, 0.16, 14]} />
            <meshStandardMaterial color="#17191a" roughness={0.9} />
          </mesh>
        )),
      )}
    </group>
  );
}

function PalletStack() {
  const c = center(ANNEX.pallets);
  return (
    <group position={[c.x, 0, c.z]}>
      {[0.07, 0.21, 0.35].map((y) => (
        <group key={y}>
          <B at={[0, y, 0]} size={[c.w, 0.045, c.d]} color="#9a7a52" roughness={0.9} surface="wood" />
          {[-c.d / 2 + 0.12, 0, c.d / 2 - 0.12].map((z) => (
            <B key={z} at={[0, y - 0.045, z]} size={[c.w - 0.1, 0.05, 0.12]} color="#84663f" roughness={0.9} surface="wood" />
          ))}
        </group>
      ))}
    </group>
  );
}

function CrateStack() {
  const c = center(ANNEX.crates);
  const crates = useMemo(() => {
    const r = random(77);
    const out: { x: number; y: number; z: number; s: V3; color: string }[] = [];
    for (const [dx, dz] of [[-0.7, -0.9], [0.55, -0.95], [-0.6, 0.6], [0.6, 0.55], [-0.1, -0.2]] as const) {
      const w = 0.9 + r() * 0.4;
      const h = 0.7 + r() * 0.45;
      out.push({ x: dx, y: h / 2, z: dz, s: [w, h, 0.9 + r() * 0.4], color: r() > 0.5 ? "#c89f6d" : "#b2957a" });
    }
    out.push({ x: -0.55, y: 1.35, z: -0.75, s: [0.85, 0.7, 0.85], color: "#d2ab79" });
    return out;
  }, []);
  return (
    <group position={[c.x, 0, c.z]}>
      {crates.map((b, i) => (
        <B key={i} at={[b.x, b.y, b.z]} size={b.s} color={b.color} roughness={0.9} surface="cardboard" />
      ))}
    </group>
  );
}

/** The warehouse at the end of the corridor. */
function Gudang({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  const g = center(ANNEX.gudang);
  const h = ANNEX.gudangHeight;
  const south = ANNEX.gudang.maxZ;
  // The 7 m south wall would stand between the follow camera and a guest inside the shed,
  // so it hides (like the lobby's north wall) once the guest crosses into the warehouse.
  const southWall = useRef<THREE.Group>(null);
  useFrame(() => {
    if (southWall.current) southWall.current.visible = selfPos.current.z > south + 0.3;
  });
  return (
    <group>
      <B at={[g.x, 0.005, g.z]} size={[g.w, 0.01, g.d]} color="#c9c7be" roughness={0.6} surface="concrete" />
      {/* Yellow aisle markings along the racking rows. */}
      {[2.4, 7.0, 10.8].map((x) => (
        <B key={x} at={[x, 0.012, -29.5]} size={[0.09, 0.008, 8.6]} color="#d9a62e" roughness={0.6} />
      ))}
      <B at={[6.2, 0.012, -25.1]} size={[14.5, 0.008, 0.09]} color="#d9a62e" roughness={0.6} />
      {/* South wall, split by the corridor opening with a header. */}
      <group userData={TOGGLED} ref={southWall}>
        <B at={[(ANNEX.gudang.minX + ANNEX.corridor.minX) / 2, h / 2, south - 0.1]} size={[ANNEX.corridor.minX - ANNEX.gudang.minX, h, 0.2]} color="#b4b2a7" surface="sheet" />
        <B at={[(ANNEX.corridor.maxX + ANNEX.gudang.maxX) / 2, h / 2, south - 0.1]} size={[ANNEX.gudang.maxX - ANNEX.corridor.maxX, h, 0.2]} color="#b4b2a7" surface="sheet" />
        <B at={[DOOR_X, (3.2 + h) / 2, south - 0.1]} size={[ANNEX.corridor.maxX - ANNEX.corridor.minX, h - 3.2, 0.2]} color="#b4b2a7" surface="sheet" />
        <Sign text="GUDANG" position={[DOOR_X, 2.86, south + 0.01]} width={1.7} height={0.42} color="#f2efe2" background="#2c2f2e" px={150} />
      </group>
      <B at={[ANNEX.gudang.minX - 0.1, h / 2, g.z]} size={[0.2, h, g.d]} color="#b4b2a7" surface="sheet" />
      <B at={[ANNEX.gudang.maxX + 0.1, h / 2, g.z]} size={[0.2, h, g.d]} color="#b4b2a7" surface="sheet" />
      <B at={[g.x, h / 2, ANNEX.gudang.minZ - 0.1]} size={[g.w + 0.4, h, 0.2]} color="#aeaca1" surface="sheet" />
      {/* Scuffed lower band so the shed reads industrial. */}
      {[ANNEX.gudang.minX + 0.01, ANNEX.gudang.maxX - 0.01].map((x) => (
        <B key={x} at={[x, 0.6, g.z]} size={[0.02, 1.2, g.d]} color="#8e8c82" surface="concrete" />
      ))}
      <B at={[g.x, 0.6, ANNEX.gudang.minZ + 0.01]} size={[g.w, 1.2, 0.02]} color="#8e8c82" surface="concrete" />
      <Sign text="GUDANG · WAREHOUSE" position={[g.x, 4.7, ANNEX.gudang.minZ + 0.02]} width={6.4} height={0.75} color="#f2e9cf" glow="#caa84e" px={120} />
      {/* Ceiling, beams and hanging bay lights. */}
      <B at={[g.x, h + 0.07, g.z]} size={[g.w + 0.4, 0.14, g.d + 0.4]} color="#565a58" />
      {[-25.5, -28.6, -31.7].map((z) => (
        <B key={z} at={[g.x, h - 0.2, z]} size={[g.w + 0.4, 0.22, 0.3]} color="#44484a" />
      ))}
      {([[2, -25.3], [11, -25.3], [2, -32.6], [11, -32.6]] as const).map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, 0, z]}>
          <B at={[0, h - 0.5, 0]} size={[0.04, 0.9, 0.04]} color="#2c2f2e" />
          <mesh position={[0, h - 1.0, 0]}>
            <cylinderGeometry args={[0.34, 0.5, 0.3, 14]} />
            <meshStandardMaterial color="#3a3d3c" roughness={0.5} />
          </mesh>
          <mesh position={[0, h - 1.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.3, 14]} />
            <meshBasicMaterial color="#fff3da" toneMapped={false} />
          </mesh>
          <pointLight position={[0, h - 1.4, 0]} intensity={14} distance={12} color="#fff3da" />
        </group>
      ))}
      {ANNEX.racks.map((r, i) => (
        <Rack key={i} box={r} seed={31 + i * 17} />
      ))}
      <Forklift />
      <PalletStack />
      <CrateStack />
    </group>
  );
}

/**
 * Everything behind the lobby's north wall: the sliding service door, the room-lined corridor and
 * the warehouse. Collision for all of it lives in the shared floor-1 layout (ANNEX boxes).
 */
export function LobbyAnnex({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  // Guests in here are lit by the zone's baked lamps; in the lobby they are not.
  useFrame(() => setFill(selfPos.current.z < -11.2 ? "annex" : REALISTIC ? "lobby" : null));
  return (
    <group>
      {/* Dark backstage shroud: fills the view around the corridor while the lobby's north wall
          is hidden, and caps the solid masses so no background bleeds in at the frame edges. */}
      <group userData={LIVE}>
      <B at={[-5.2, 6.3, -11.6]} size={[21.6, 12.6, 0.3]} color="#2b2d2c" />
      <B at={[12.2, 6.3, -11.6]} size={[7.6, 12.6, 0.3]} color="#2b2d2c" />
      <B at={[0, 8.11, -11.6]} size={[32.5, 9.0, 0.3]} color="#2b2d2c" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -22.7]}>
        <planeGeometry args={[32.4, 23.4]} />
        <meshStandardMaterial color="#202322" roughness={0.95} />
      </mesh>
      </group>
      <ServiceDoor selfPos={selfPos} />
      {/* Corridor and warehouse exist only once the service door starts to open (2.8 m radius). */}
      <Reveal selfPos={selfPos} shown={nearAnnex}>
        <group userData={zone("annex")}>
          {REALISTIC ? <RealCorridor selfPos={selfPos} /> : <Corridor />}
          {REALISTIC ? <RealGudang selfPos={selfPos} /> : <Gudang selfPos={selfPos} />}
        </group>
      </Reveal>
    </group>
  );
}
