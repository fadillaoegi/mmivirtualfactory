import { PLANT } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { REALISTIC } from "../realistic";
import { RealPlant } from "./RealPlant";
import { KeyLight } from "../KeyLight";
import { Steam } from "../sprites";
import { LIVE } from "../StaticBatch";
import { Surface } from "../surfaces";
import { Bottle, CeilingLamp, PALETTE, Shell, Sign } from "../Building";

type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

// Low metalness: there is no environment map, so high-metal surfaces would render almost black.
const STEEL = { color: "#cfd5db", metalness: 0.35, roughness: 0.4 } as const;
const PRODUCT = ["#f3c6c0", "#ffffff", "#d46a8c"];

function Tank({ x, z, label, liquid }: { x: number; z: number; label: string; liquid: string }) {
  const paddle = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (paddle.current) paddle.current.rotation.y += Math.min(dt, 0.1) * 2.2;
  });
  const r = PLANT.tankRadius;
  return (
    <group position={[x, 0, z]}>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return (
          <mesh key={i} position={[Math.cos(a) * (r - 0.2), 0.35, Math.sin(a) * (r - 0.2)]}>
            <cylinderGeometry args={[0.07, 0.07, 0.7, 8]} />
            <Surface kind="steel" {...STEEL} />
          </mesh>
        );
      })}
      <mesh position={[0, 1.9, 0]}>
        <cylinderGeometry args={[r, r, 2.4, 28]} />
        <Surface kind="steel" {...STEEL} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <sphereGeometry args={[r, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <Surface kind="steel" {...STEEL} />
      </mesh>
      {/* open top with the product visible */}
      <mesh position={[0, 3.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[r - 0.08, r + 0.05, 28]} />
        <meshStandardMaterial {...STEEL} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 3.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r - 0.08, 28]} />
        <meshStandardMaterial color={liquid} roughness={0.25} emissive={liquid} emissiveIntensity={0.15} />
      </mesh>
      {/* agitator motor and bridge */}
      <mesh position={[0, 3.2, 0]}>
        <boxGeometry args={[r * 2.2, 0.12, 0.25]} />
        <meshStandardMaterial color="#3a4048" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.55, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.6, 14]} />
        <meshStandardMaterial color={PALETTE.brand} roughness={0.5} />
      </mesh>
      <group userData={LIVE} ref={paddle} position={[0, 3.05, 0]}>
        <mesh>
          <boxGeometry args={[r * 1.5, 0.04, 0.12]} />
          <Surface kind="steel" {...STEEL} />
        </mesh>
      </group>
      {/* gauge */}
      <mesh position={[0, 2.2, r + 0.01]}>
        <circleGeometry args={[0.18, 18]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <Sign text={label} position={[0, 1.35, r + 0.02]} width={1.8} height={0.26} color="#ffffff" px={110} background={PALETTE.brand} />
    </group>
  );
}

function Pipes() {
  // A header pipe from the tanks toward the filling machine.
  return (
    <group>
      <mesh position={[-9, 3.6, -5.3]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 9, 10]} />
        <Surface kind="steel" {...STEEL} />
      </mesh>
      <mesh position={[-4.5, 3.6, -2.6]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 5.4, 10]} />
        <Surface kind="steel" {...STEEL} />
      </mesh>
      <mesh position={[-4.5, 2.6, 0.1]}>
        <cylinderGeometry args={[0.1, 0.1, 2, 10]} />
        <Surface kind="steel" {...STEEL} />
      </mesh>
    </group>
  );
}

function Conveyor() {
  const c = center(PLANT.conveyor);
  const count = 18;
  const bottles = useRef<(THREE.Group | null)[]>([]);
  const offset = useRef(0);
  const rollers = useMemo(() => Array.from({ length: Math.floor(c.w / 0.5) }, (_, i) => -c.w / 2 + 0.25 + i * 0.5), [c.w]);
  useFrame((_, dt) => {
    offset.current = (offset.current + Math.min(dt, 0.1) * 0.9) % c.w;
    bottles.current.forEach((b, i) => {
      if (!b) return;
      const x = ((i * c.w) / count + offset.current) % c.w;
      b.position.x = -c.w / 2 + x;
      // filled after the filler (x = 4 from the start), capped after the capper (x = 9)
      const filled = x > 4.2;
      const capped = x > 9.2;
      const fill = b.children[0];
      const cap = b.children[1];
      if (fill) fill.visible = filled;
      if (cap) cap.visible = capped;
    });
  });
  return (
    <group position={[c.x, 0, c.z]}>
      {/* frame */}
      <mesh position={[0, 0.85, 0]}>
        <boxGeometry args={[c.w, 0.08, c.d]} />
        <meshStandardMaterial color="#2c3036" roughness={0.6} />
      </mesh>
      {[-c.d / 2, c.d / 2].map((z) => (
        <mesh key={z} position={[0, 0.92, z]}>
          <boxGeometry args={[c.w, 0.14, 0.06]} />
          <Surface kind="steel" {...STEEL} />
        </mesh>
      ))}
      {rollers.map((x) => (
        <mesh key={x} position={[x, 0.42, 0]}>
          <boxGeometry args={[0.06, 0.84, c.d - 0.2]} />
          <meshStandardMaterial color="#596069" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      {Array.from({ length: count }, (_, i) => (
        <group key={i} userData={LIVE} ref={(el) => (bottles.current[i] = el)} position={[0, 0.9, 0]}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.1, 0.11, 0.24, 12]} />
            <meshStandardMaterial color={PRODUCT[i % PRODUCT.length]} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.27, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.06, 10]} />
            <meshStandardMaterial color={PALETTE.gold} metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.105, 0.115, 0.25, 12, 1, true]} />
            <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.3} />
          </mesh>
        </group>
      ))}
      {/* filling machine (gantry) and capping machine */}
      {[
        { x: -c.w / 2 + 4, label: "FILLING", color: PALETTE.brand },
        { x: -c.w / 2 + 9, label: "CAPPING", color: "#2f8f8a" },
      ].map((m) => (
        <group key={m.label} position={[m.x, 0, 0]}>
          {[-0.85, 0.85].map((z) => (
            <mesh key={z} position={[0, 1.3, z]}>
              <boxGeometry args={[0.2, 2.6, 0.2]} />
              <Surface kind="steel" {...STEEL} />
            </mesh>
          ))}
          <mesh position={[0, 2.35, 0]}>
            <boxGeometry args={[1.6, 0.9, 1.9]} />
            <meshStandardMaterial color={m.color} roughness={0.5} />
          </mesh>
          {[-0.4, 0, 0.4].map((dx) => (
            <mesh key={dx} position={[dx, 1.6, 0]}>
              <cylinderGeometry args={[0.04, 0.02, 0.6, 8]} />
              <Surface kind="steel" {...STEEL} />
            </mesh>
          ))}
          <Sign text={m.label} position={[0, 2.35, 0.96]} width={1.4} height={0.28} color="#ffffff" px={130} />
          <mesh position={[0.6, 2.75, 0.96]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <meshBasicMaterial color="#7dff9b" toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Sign text="FILLING & CAPPING LINE" position={[2, 0.55, c.d / 2 + 0.01]} width={4} height={0.32} color="#ffffff" px={110} background="#2c3036" />
    </group>
  );
}

function QcBench() {
  const c = center(PLANT.qcBench);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[c.w, 0.9, c.d]} />
        <meshStandardMaterial color="#f1f4f6" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.92, 0]}>
        <boxGeometry args={[c.w + 0.1, 0.05, c.d + 0.1]} />
        <meshStandardMaterial color="#23272c" roughness={0.4} />
      </mesh>
      {/* glass hood */}
      <mesh position={[-1.5, 1.5, -0.1]}>
        <boxGeometry args={[2, 1.1, 1]} />
        <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.22} roughness={0.05} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <Bottle key={i} kind={i % 2 ? "jar" : "pump"} color={PRODUCT[i % PRODUCT.length] as string} position={[-2.2 + i * 0.45, 0.95, 0]} />
      ))}
      {/* analyser screen */}
      <group position={[1.5, 0.95, -0.2]}>
        <mesh position={[0, 0.35, 0]}>
          <boxGeometry args={[1.1, 0.65, 0.05]} />
          <meshStandardMaterial color="#121216" />
        </mesh>
        <mesh position={[0, 0.35, 0.03]}>
          <planeGeometry args={[1.0, 0.56]} />
          <meshBasicMaterial color="#123a2a" toneMapped={false} />
        </mesh>
        <Sign text="PASS ✓" position={[0, 0.35, 0.04]} width={0.9} height={0.3} color="#7dff9b" glow="#3dd16b" px={170} />
      </group>
      <Sign text="QUALITY CONTROL" position={[0, 0.55, c.d / 2 + 0.01]} width={2.8} height={0.3} color={PALETTE.brand} px={110} />
    </group>
  );
}

function Carton({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[0.6, 0.4, 0.45]} />
        <Surface kind="cardboard" color="#c79a6b" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.401, 0]}>
        <boxGeometry args={[0.62, 0.005, 0.08]} />
        <meshStandardMaterial color="#d9c09a" />
      </mesh>
    </group>
  );
}

function PackingStation() {
  const c = center(PLANT.packing);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[c.w, 0.9, c.d]} />
        <Surface kind="wood" color={PALETTE.wood} roughness={0.7} />
      </mesh>
      {[-2, -1.2, 1.4, 2.2].map((x, i) => (
        <Carton key={x} position={[x, 0.9, i % 2 ? 0.3 : -0.3]} />
      ))}
      {[-0.4, 0, 0.4].map((x) => (
        <Bottle key={x} kind="pump" color="#f3c6c0" position={[x, 0.9, 0.4]} />
      ))}
      <Sign text="PACKAGING & LABELING" position={[0, 0.55, c.d / 2 + 0.01]} width={3.6} height={0.3} color="#ffffff" px={110} />
    </group>
  );
}

function Rack({ box }: { box: BoxDef }) {
  const c = center(box);
  const shelves = [0.1, 1.0, 1.9, 2.8];
  return (
    <group position={[c.x, 0, c.z]}>
      {[-c.w / 2, c.w / 2, -c.w / 6, c.w / 6].map((x) =>
        [-c.d / 2, c.d / 2].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 1.6, z]}>
            <boxGeometry args={[0.08, 3.2, 0.08]} />
            <meshStandardMaterial color="#2d5b9a" />
          </mesh>
        )),
      )}
      {shelves.map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0]}>
            <boxGeometry args={[c.w, 0.06, c.d]} />
            <meshStandardMaterial color="#e48a2c" />
          </mesh>
          {y < 2.8 &&
            [-2.2, -1.4, -0.6, 0.6, 1.4, 2.2].map((x, i) => ((i + Math.round(y * 3)) % 4 !== 0 ? <Carton key={x} position={[x, y + 0.03, 0]} scale={1.1} /> : null))}
        </group>
      ))}
    </group>
  );
}

function Forklift() {
  const f = PLANT.forklift;
  return (
    <group position={[f.x, 0, f.z]} rotation={[0, -0.6, 0]}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.9, 0.6, 1.4]} />
        <meshStandardMaterial color="#f2c230" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.25, 0.15]}>
        <boxGeometry args={[0.85, 0.06, 0.9]} />
        <meshStandardMaterial color="#2b2b30" />
      </mesh>
      {[-0.4, 0.4].map((x) => (
        <mesh key={x} position={[x, 0.85, 0.15]}>
          <boxGeometry args={[0.05, 0.8, 0.05]} />
          <meshStandardMaterial color="#2b2b30" />
        </mesh>
      ))}
      <mesh position={[0, 1.1, -0.75]}>
        <boxGeometry args={[0.8, 2.0, 0.08]} />
        <meshStandardMaterial color="#3a3a40" />
      </mesh>
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 0.1, -1.15]}>
          <boxGeometry args={[0.1, 0.05, 0.8]} />
          <meshStandardMaterial color="#3a3a40" />
        </mesh>
      ))}
      {[
        [-0.5, -0.45],
        [0.5, -0.45],
        [-0.5, 0.5],
        [0.5, 0.5],
      ].map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x as number, 0.2, z as number]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.2, 0.2, 0.15, 12]} />
          <meshStandardMaterial color="#1b1b1f" />
        </mesh>
      ))}
    </group>
  );
}

/** Yellow safety walkway lines on the floor. */
function SafetyLines() {
  const lines: [number, number, number, number][] = [
    // x, z, length, rotation
    [0, 2.2, 30, 0],
    [0, -2.2, 22, 0],
    [7.5, 0, 4.4, Math.PI / 2],
  ];
  return (
    <group>
      {lines.map(([x, z, len, rot], i) => (
        <mesh key={i} position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, rot]}>
          <planeGeometry args={[len, 0.12]} />
          <meshBasicMaterial color="#f2c230" />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Floor 3 — Produksi & Quality Control: mixing tanks (north-west), the filling & capping line across
 * the middle (pass through the gap east of it), the QC bench, packing table (east) and the warehouse racks.
 */
export function Plant({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  if (REALISTIC) return <RealPlant selfPos={selfPos} />;
  return (
    <group>
      <ambientLight intensity={0.55} color="#f4f7ff" />
      <hemisphereLight args={["#eef4ff", "#9aa3ad", 0.7]} />
      <KeyLight from={[4, 14, 6]} intensity={1.1} color="#ffffff" selfPos={selfPos} />
      <Shell floorColors={["#b9c3c6", "#b3bdc0", "rgba(80,90,95,0.25)"]} wall="#dfe3e6" accentWall="#d5dade" repeat={10} />
      <mesh position={[-1, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 4.4]} />
        <Surface kind="epoxy" color="#9fb7b0" roughness={0.45} />
      </mesh>
      <SafetyLines />
      {PLANT.tanks.map((t, i) => (
        <Tank key={i} x={t.x} z={t.z} label={["MIXING A", "MIXING B", "MIXING C"][i] as string} liquid={["#f6c7cf", "#fff6ea", "#cfe9d9"][i] as string} />
      ))}
      <Steam origins={PLANT.tanks.map((t) => [t.x, 3.15, t.z] as const)} />
      <Pipes />
      <Conveyor />
      <QcBench />
      <PackingStation />
      {PLANT.racks.map((r, i) => (
        <Rack key={i} box={r} />
      ))}
      <Forklift />
      {/* GMP board on the west wall */}
      <group position={[-15.97, 0, 3]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[4, 2.2, 0.05]} />
          <meshStandardMaterial color="#2e4600" />
        </mesh>
        <Sign text="CPKB GRADE A" position={[0, 2.7, 0.04]} width={3.4} height={0.45} color="#ffffff" px={140} />
        <Sign text="ISO 22716 · ISO 9001" position={[0, 2.05, 0.04]} width={3.4} height={0.35} color="#d8f3e6" px={110} />
        <Sign text="Wajib hairnet & jas di area produksi" position={[0, 1.5, 0.04]} width={3.4} height={0.26} color="#ffe9a8" px={70} />
      </group>
      <Sign text="PRODUKSI · LANTAI 3" position={[2, 3.6, -10.97]} width={5} height={0.5} color={PALETTE.brand} px={120} />
      {[-10, 0, 10].map((x) => [-6, 3, 8].map((z) => <CeilingLamp key={`${x}:${z}`} x={x} z={z} color="#f6faff" intensity={6} />))}
    </group>
  );
}
