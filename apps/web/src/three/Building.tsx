import { REALISTIC } from "./realistic";
import { FLOOR_BOUNDS, LOBBY, ELEVATOR_WIDTH, elevatorDoor, floorInfo, type FloorNumber } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { LIVE } from "./StaticBatch";
import { Leaves } from "./foliage";
import { Surface, tileNormalMap } from "./surfaces";
import { useLabelTexture } from "./textures";

/** Brand palette for the 3D world (mashmoshem.co.id green #435c10 + amber accent #fbbc34). */
export const PALETTE = {
  brand: "#435c10",
  brandDeep: "#2e4600",
  leaf: "#7a942e",
  accent: "#fbbc34",
  gold: "#b98a2e",
  mist: "#e6edd6",
  cream: "#f6f3e8",
  marble: "#ece9df",
  wood: "#b98a62",
  sage: "#8fae8b",
  steel: "#c3c8cf",
  glass: "#bfe3ee",
  ink: "#232a1c",
} as const;

export const WALL_HEIGHT = 4.2;
const W = FLOOR_BOUNDS.maxX - FLOOR_BOUNDS.minX;
const D = FLOOR_BOUNDS.maxZ - FLOOR_BOUNDS.minZ;

export function makeTileTexture(a: string, b: string, line: string, tiles = 2): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const step = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? a : b;
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  // soft marble veins
  ctx.strokeStyle = "rgba(120,110,105,0.12)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * size, 0);
    ctx.bezierCurveTo(Math.random() * size, size * 0.3, Math.random() * size, size * 0.7, Math.random() * size, size);
    ctx.stroke();
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Floor, back wall, side walls and a low front (south) wall the camera looks over. */
export function Shell({
  floorColors,
  wall,
  accentWall,
  repeat = 8,
  frontWall = "low",
  hole,
  northGap,
  children,
}: {
  floorColors: [string, string, string];
  wall: string;
  accentWall?: string;
  repeat?: number;
  frontWall?: "low" | "glass" | "none";
  /** Rectangular opening cut out of the floor slab (world coordinates), e.g. an atrium void. */
  hole?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Opening in the north wall (world x range), e.g. where a mezzanine overlooks an atrium. */
  northGap?: { minX: number; maxX: number };
  children?: ReactNode;
}) {
  const tex = useMemo(() => {
    const t = makeTileTexture(...floorColors);
    t.repeat.set(repeat, (repeat * D) / W);
    return t;
  }, [floorColors, repeat]);
  const cx = (FLOOR_BOUNDS.minX + FLOOR_BOUNDS.maxX) / 2;
  const cz = (FLOOR_BOUNDS.minZ + FLOOR_BOUNDS.maxZ) / 2;
  const floorGeometry = useMemo(() => {
    const w = W + 1;
    const d = D + 1;
    if (!hole) return new THREE.PlaneGeometry(w, d);
    // Shape space maps to the floor plane as x = worldX - cx, y = -(worldZ - cz).
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -d / 2);
    shape.lineTo(w / 2, -d / 2);
    shape.lineTo(w / 2, d / 2);
    shape.lineTo(-w / 2, d / 2);
    shape.closePath();
    const cut = new THREE.Path();
    cut.moveTo(hole.minX - cx, -(hole.maxZ - cz));
    cut.lineTo(hole.maxX - cx, -(hole.maxZ - cz));
    cut.lineTo(hole.maxX - cx, -(hole.minZ - cz));
    cut.lineTo(hole.minX - cx, -(hole.minZ - cz));
    cut.closePath();
    shape.holes.push(cut);
    const g = new THREE.ShapeGeometry(shape);
    // ShapeGeometry writes raw shape coordinates as UVs; remap to the 0..1 range PlaneGeometry uses.
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, (uv.getY(i) + d / 2) / d);
    uv.needsUpdate = true;
    return g;
  }, [hole]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} geometry={floorGeometry}>
        <meshStandardMaterial map={tex} normalMap={tileNormalMap(repeat, (repeat * D) / W)} roughness={0.35} metalness={0.05} />
      </mesh>
      {/* north wall (optionally split around an atrium opening) */}
      {(northGap
        ? [
            { minX: FLOOR_BOUNDS.minX - 0.5, maxX: northGap.minX },
            { minX: northGap.maxX, maxX: FLOOR_BOUNDS.maxX + 0.5 },
          ]
        : [{ minX: FLOOR_BOUNDS.minX - 0.5, maxX: FLOOR_BOUNDS.maxX + 0.5 }]
      ).map((seg) => (
        <mesh key={seg.minX} position={[(seg.minX + seg.maxX) / 2, WALL_HEIGHT / 2, FLOOR_BOUNDS.minZ - 0.25]}>
          <boxGeometry args={[seg.maxX - seg.minX, WALL_HEIGHT, 0.5]} />
          <Surface kind="plaster" color={accentWall ?? wall} roughness={0.9} />
        </mesh>
      ))}
      {/* side walls */}
      {[FLOOR_BOUNDS.minX - 0.25, FLOOR_BOUNDS.maxX + 0.25].map((x) => (
        <mesh key={x} position={[x, WALL_HEIGHT / 2, cz]}>
          <boxGeometry args={[0.5, WALL_HEIGHT, D + 1]} />
          <Surface kind="plaster" color={wall} roughness={0.9} />
        </mesh>
      ))}
      {/* skirting (split with the wall so no gold line floats across the opening) */}
      {(northGap
        ? [
            { minX: FLOOR_BOUNDS.minX, maxX: northGap.minX },
            { minX: northGap.maxX, maxX: FLOOR_BOUNDS.maxX },
          ]
        : [{ minX: FLOOR_BOUNDS.minX, maxX: FLOOR_BOUNDS.maxX }]
      ).map((seg) => (
        <mesh key={seg.minX} position={[(seg.minX + seg.maxX) / 2, 0.08, FLOOR_BOUNDS.minZ + 0.01]}>
          <boxGeometry args={[seg.maxX - seg.minX, 0.16, 0.04]} />
          <meshStandardMaterial color={PALETTE.gold} metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
      {frontWall === "low" && (
        <mesh position={[cx, 0.35, FLOOR_BOUNDS.maxZ + 0.2]}>
          <boxGeometry args={[W + 1, 0.7, 0.4]} />
          <meshStandardMaterial color={wall} roughness={0.9} />
        </mesh>
      )}
      {frontWall === "glass" && <GlassFront />}
      {children}
    </group>
  );
}

function GlassFront() {
  const z = FLOOR_BOUNDS.maxZ + 0.1;
  const panes = [-14, -10, -6, 6, 10, 14];
  return (
    <group>
      {panes.map((x) => (
        <mesh key={x} position={[x, 1.1, z]}>
          <boxGeometry args={[3.9, 2.2, 0.08]} />
          <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.18} roughness={0.05} metalness={0.2} />
        </mesh>
      ))}
      {[-16, -12, -8, -4, 4, 8, 12, 16].map((x) => (
        <mesh key={x} position={[x, 1.1, z]}>
          <boxGeometry args={[0.12, 2.2, 0.14]} />
          <meshStandardMaterial color={PALETTE.ink} metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* entrance doors (open) */}
      {[-2.9, 2.9].map((x) => (
        <mesh key={x} position={[x, 1.1, z + 0.6]} rotation={[0, x < 0 ? -0.9 : 0.9, 0]}>
          <boxGeometry args={[1.9, 2.2, 0.06]} />
          <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.25} roughness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

/** Flat text sign (canvas texture, no runtime font fetching). */
export function Sign({
  text,
  position,
  rotation = [0, 0, 0],
  width = 4,
  height = 0.6,
  color = "#ffffff",
  glow = "rgba(0,0,0,0)",
  font = "Nunito",
  weight = 800,
  px = 96,
  background,
}: {
  text: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  height?: number;
  color?: string;
  glow?: string;
  font?: string;
  weight?: number;
  px?: number;
  background?: string;
}) {
  const ratio = width / height;
  const cw = 1024;
  const ch = Math.max(32, Math.round(cw / ratio));
  const tex = useLabelTexture(text, { font, weight, size: px, color, glow, width: cw, height: ch });
  return (
    <group position={position} rotation={rotation}>
      {background && (
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[width * 1.04, height * 1.2]} />
          <meshStandardMaterial color={background} roughness={0.6} />
        </mesh>
      )}
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Floor-specific elevator door; slides open when a guest walks up. */
export function Elevator({ floor, selfPos }: { floor: FloorNumber; selfPos: RefObject<{ x: number; z: number }> }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const open = useRef(0);
  const info = floorInfo(floor);
  const lobby = floor === 1;
  const door = elevatorDoor(floor);
  const width = lobby ? LOBBY.elevator.width : ELEVATOR_WIDTH;
  const height = lobby ? LOBBY.elevator.height : 2.7;
  const half = width / 4;
  const frameColor = lobby ? "#373f38" : PALETTE.gold;
  useFrame((_, dt) => {
    const me = selfPos.current;
    const near = me ? Math.hypot(me.x - door.x, me.z - door.z) < 3.2 : false;
    open.current += ((near ? 1 : 0) - open.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 6));
    const slide = open.current * half * 1.8;
    if (left.current) left.current.position.x = -half - slide;
    if (right.current) right.current.position.x = half + slide;
  });
  if (lobby) {
    return (
      <group position={[door.x, 0, door.z]}>
        <mesh position={[0, 1.7, 0]}>
          <boxGeometry args={[width + 0.31, 3.4, 0.12]} />
          <meshStandardMaterial color="#1c211f" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.67, 0.065]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial color="#080e0b" />
        </mesh>
        {[left, right].map((ref, i) => (
          <mesh key={i} userData={LIVE} ref={ref} position={[i === 0 ? -half : half, 1.67, 0.08]}>
            <boxGeometry args={[width / 2 - 0.008, height, 0.04]} />
            <meshStandardMaterial color={REALISTIC ? "#9a9e9b" : "#333c39"} metalness={REALISTIC ? 0.95 : 0.4} roughness={0.28} />
          </mesh>
        ))}
        <Sign text="1" position={[-1.06, 2.9, 0.05]} width={0.2} height={0.3} color="#282c27" px={160} />
        <mesh position={[-0.95, 1.35, 0.07]}>
          <boxGeometry args={[0.1, 0.22, 0.035]} />
          <meshStandardMaterial color="#777f73" metalness={0.4} roughness={0.3} />
        </mesh>
        <mesh position={[-0.95, 1.35, 0.095]}>
          <sphereGeometry args={[0.025, 8, 6]} />
          <meshBasicMaterial color="#c9d6ba" />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[door.x, 0, door.z + 0.02]}>
      <mesh position={[0, 1.35, -0.012]}>
        <planeGeometry args={[ELEVATOR_WIDTH - 0.1, 2.7]} />
        <meshStandardMaterial color="#6b5f55" emissive="#ffe8cf" emissiveIntensity={1.1} />
      </mesh>
      {REALISTIC && <LiftCabin />}
      {[left, right].map((ref, i) => (
        <mesh key={i} userData={LIVE} ref={ref} position={[i === 0 ? -half : half, 1.35, 0.03]}>
          <boxGeometry args={[ELEVATOR_WIDTH / 2, 2.7, 0.05]} />
          <meshStandardMaterial color={lobby ? "#424c46" : PALETTE.steel} metalness={lobby ? 0.4 : 0.85} roughness={0.25} />
        </mesh>
      ))}
      {[-(ELEVATOR_WIDTH / 2 + 0.1), ELEVATOR_WIDTH / 2 + 0.1].map((x) => (
        <mesh key={x} position={[x, 1.45, 0.06]}>
          <boxGeometry args={[0.2, 2.9, 0.14]} />
          <meshStandardMaterial color={frameColor} metalness={0.5} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 2.95, 0.06]}>
        <boxGeometry args={[ELEVATOR_WIDTH + 0.4, 0.22, 0.14]} />
        <meshStandardMaterial color={frameColor} metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 3.4, 0.05]}>
        <boxGeometry args={[1.4, 0.55, 0.06]} />
        <meshStandardMaterial color="#141016" />
      </mesh>
      <Sign text={`LIFT · ${info.label}`} position={[0, 3.4, 0.09]} width={1.3} height={0.42} color="#ffe9b8" glow="#fbbc34" px={150} />
      <mesh position={[ELEVATOR_WIDTH / 2 + 0.45, 1.3, 0.04]}>
        <boxGeometry args={[0.16, 0.34, 0.05]} />
        <meshStandardMaterial color={PALETTE.steel} metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[ELEVATOR_WIDTH / 2 + 0.45, 1.3, 0.08]}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshBasicMaterial color="#ffb08a" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Realistic look: the steel cabin behind the doors, painted in perspective on one plane. */
function LiftCabin() {
  const map = useMemo(() => {
    const W = 256, H = 384, c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    const face = (points: readonly (readonly [number, number])[], from: string, to: string, x0: number, y0: number, x1: number, y1: number) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, from);
      g.addColorStop(1, to);
      ctx.fillStyle = g;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.fill();
    };
    const l = 42, r = W - 42, t = 40, b = H - 62;
    face([[0, 0], [W, 0], [r, t], [l, t]], "#e9e6de", "#c9c6bf", 0, 0, 0, t);
    face([[0, H], [W, H], [r, b], [l, b]], "#4b4a48", "#6d6b67", 0, H, 0, b);
    face([[0, 0], [l, t], [l, b], [0, H]], "#8d8f90", "#b4b6b6", 0, 0, l, 0);
    face([[W, 0], [r, t], [r, b], [W, H]], "#8d8f90", "#b4b6b6", W, 0, r, 0);
    face([[l, t], [r, t], [r, b], [l, b]], "#d2d2ce", "#a3a4a3", 0, t, 0, b);
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ([[70, 10], [186, 10], [176, 30], [80, 30]] as const).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();
    // panel joints and the handrail
    ctx.strokeStyle = "rgba(60,62,63,.45)";
    ctx.lineWidth = 1.5;
    for (const x of [l + (r - l) / 3, l + ((r - l) * 2) / 3]) { ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x, b); ctx.stroke(); }
    ctx.strokeStyle = "#5c5f60";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(6, 262);
    ctx.lineTo(l + 6, 226);
    ctx.lineTo(r - 6, 226);
    ctx.lineTo(W - 6, 262);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position={[0, 1.35, 0]} userData={LIVE}><planeGeometry args={[ELEVATOR_WIDTH - 0.1, 2.7]} /><meshBasicMaterial map={map} /></mesh>;
}

export type BottleKind = "pump" | "jar" | "tube" | "dropper" | "spray";

/** Small cosmetic container; `scale` 1 ≈ 25 cm tall. */
export function Bottle({ kind, color, cap = PALETTE.gold, position, scale = 1 }: { kind: BottleKind; color: string; cap?: string; position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      {kind === "jar" && (
        <>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.12, 16]} />
            <meshStandardMaterial color={color} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.105, 0.105, 0.05, 16]} />
            <meshStandardMaterial color={cap} metalness={0.7} roughness={0.25} />
          </mesh>
        </>
      )}
      {kind === "tube" && (
        <>
          <mesh position={[0, 0.13, 0]} scale={[1, 1, 0.55]}>
            <cylinderGeometry args={[0.07, 0.05, 0.22, 12]} />
            <meshStandardMaterial color={color} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.04, 10]} />
            <meshStandardMaterial color={cap} metalness={0.6} roughness={0.3} />
          </mesh>
        </>
      )}
      {(kind === "pump" || kind === "dropper" || kind === "spray") && (
        <>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.055, 0.06, 0.2, 14]} />
            <meshStandardMaterial color={color} roughness={0.15} transparent opacity={0.92} />
          </mesh>
          <mesh position={[0, 0.215, 0]}>
            <cylinderGeometry args={[0.03, 0.035, 0.035, 10]} />
            <meshStandardMaterial color={cap} metalness={0.7} roughness={0.25} />
          </mesh>
          {kind === "pump" && (
            <mesh position={[0.02, 0.255, 0]}>
              <boxGeometry args={[0.06, 0.025, 0.025]} />
              <meshStandardMaterial color={cap} metalness={0.7} roughness={0.25} />
            </mesh>
          )}
          {kind === "dropper" && (
            <mesh position={[0, 0.27, 0]}>
              <sphereGeometry args={[0.03, 8, 6]} />
              <meshStandardMaterial color={PALETTE.ink} roughness={0.6} />
            </mesh>
          )}
          {kind === "spray" && (
            <mesh position={[0, 0.26, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 0.05, 10]} />
              <meshStandardMaterial color={cap} metalness={0.7} roughness={0.25} />
            </mesh>
          )}
        </>
      )}
    </group>
  );
}

/** Potted plant: dark cores inside clumps of cut-out leaves. */
export function Plant({ position, scale = 1, pot = PALETTE.cream }: { position: [number, number, number]; scale?: number; pot?: string }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.28, 0.22, 0.5, 10]} />
        <meshStandardMaterial color={pot} roughness={0.7} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.3) * 0.12, 0.75 + (i % 2) * 0.2, Math.sin(i * 1.3) * 0.12]} rotation={[0.3 * Math.cos(i), i, 0.3 * Math.sin(i)]}>
          <icosahedronGeometry args={[0.2 - i * 0.015, 0]} />
          <meshStandardMaterial color="#3f6640" flatShading roughness={0.9} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <Leaves
          key={`leaves:${i}`}
          position={[Math.cos(i * 1.3) * 0.12, 0.75 + (i % 2) * 0.2, Math.sin(i * 1.3) * 0.12]}
          radius={[0.22, 0.22, 0.22]}
          count={12}
          size={0.3}
          seed={i + 3}
          color={i % 2 ? "#6fa566" : "#8cc47c"}
        />
      ))}
    </group>
  );
}

/** Round recessed ceiling light glow on the floor plus a real point light. */
export function CeilingLamp({ x, z, color = "#fff1e0", intensity = 9, distance = 11 }: { x: number; z: number; color?: string; intensity?: number; distance?: number }) {
  return <pointLight position={[x, WALL_HEIGHT - 0.3, z]} color={color} intensity={intensity} distance={distance} decay={1.6} />;
}
