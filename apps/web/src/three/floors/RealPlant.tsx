import { FLOOR_BOUNDS, PLANT } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { Steam } from "../sprites";
import { LIVE, TOGGLED } from "../StaticBatch";
import { Surface } from "../surfaces";
import { Bottle, PALETTE, Sign } from "../Building";
import { Bar, Box, CeilingPanel, center, DARK_METAL, RealShell, RoomLight, RUBBER, RUN, STAINLESS, Tube, type BoxDef, type V3 } from "./realParts";
import { Carton, Pallet, Racking, RealForklift } from "./realWarehouse";

/** Realistic production floor; same plan and collision as `Plant`. */
type Me = RefObject<{ x: number; z: number }>;
const HEIGHT = 5.6;
const PRODUCT = ["#e9b7b0", "#f4f1ea", "#c65f80"];

/** Pressure gauge face. */
function gaugeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fbfbf8";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#1c1e20";
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5, k = i % 5 ? 46 : 40;
    ctx.lineWidth = i % 5 ? 1.5 : 3;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.lineTo(64 + Math.cos(a) * k, 64 + Math.sin(a) * k);
    ctx.stroke();
  }
  ctx.strokeStyle = "#b3261e";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(82, 26);
  ctx.stroke();
  ctx.fillStyle = "#1c1e20";
  ctx.beginPath();
  ctx.arc(64, 64, 6, 0, 7);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function Gauge({ at }: { at: V3 }) {
  const dial = useMemo(gaugeTexture, []);
  useEffect(() => () => dial.dispose(), [dial]);
  return (
    <group position={at}>
      <Tube at={[0, 0, -0.05]} r={0.02} h={0.1} axis="z" {...STAINLESS} />
      <Tube at={[0, 0, 0]} r={0.11} h={0.05} axis="z" sides={28} {...STAINLESS} />
      <mesh position={[0, 0, 0.0265]}><circleGeometry args={[0.095, 28]} /><meshStandardMaterial map={dial} roughness={0.25} /></mesh>
    </group>
  );
}

function Pipe({ points, r = 0.05 }: { points: V3[]; r?: number }) {
  return (
    <group>
      {points.slice(1).map((p, i) => <Bar key={i} from={points[i]!} to={p} r={r} {...STAINLESS} />)}
      {points.slice(1, -1).map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[r * 1.02, 14, 10]} /><Surface kind="steel" color="#d3d7da" /></mesh>)}
      {/* clamp collars, as on food-grade tubing */}
      {points.slice(1).map((p, i) => {
        const a = new THREE.Vector3(...points[i]!), b = new THREE.Vector3(...p), d = b.clone().sub(a), l = d.length();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        return [0.12, 0.88].filter(() => l > 0.6).map((k) => (
          <mesh key={`${i}:${k}`} position={a.clone().lerp(b, k)} quaternion={q}><cylinderGeometry args={[r * 1.45, r * 1.45, 0.03, 16]} /><Surface kind="steel" color="#c5c9cc" /></mesh>
        ));
      })}
    </group>
  );
}

/** Jacketed stainless mixing vessel with an agitator drive on its domed lid. */
function MixingTank({ x, z, label }: { x: number; z: number; label: string }) {
  const r = PLANT.tankRadius - 0.12, legs = [0.25, 0.75, 1.25, 1.75];
  const steel = <Surface kind="steel" color="#d3d7da" roughness={0.24} />;
  return (
    <group position={[x, 0, z]}>
      {legs.map((k) => {
        const a = k * Math.PI, X = Math.cos(a) * (r - 0.1), Z = Math.sin(a) * (r - 0.1);
        return (
          <group key={k}>
            <Tube at={[X, 0.5, Z]} r={0.065} h={1} {...STAINLESS} />
            <Tube at={[X, 0.02, Z]} r={0.12} top={0.07} h={0.04} {...STAINLESS} />
            <Box at={[X * 0.97, 1.0, Z * 0.97]} size={[0.16, 0.3, 0.16]} rot={[0, -a, 0]} {...STAINLESS} />
          </group>
        );
      })}
      <mesh position={[0, 1.95, 0]}><cylinderGeometry args={[r, r, 1.9, 48]} />{steel}</mesh>
      {/* dished bottom and lid */}
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI, 0, 0]} scale={[1, 0.38, 1]}><sphereGeometry args={[r, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />{steel}</mesh>
      <mesh position={[0, 2.96, 0]} scale={[1, 0.3, 1]}><sphereGeometry args={[r, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />{steel}</mesh>
      {/* weld seams, body flange and its clamps */}
      {[1.02, 1.62, 2.3].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.012, 6, 64]} />{steel}</mesh>)}
      <Tube at={[0, 2.93, 0]} r={r + 0.07} h={0.07} sides={48} {...STAINLESS} />
      {Array.from({ length: 12 }, (_, i) => <Box key={i} at={[Math.cos(i * 0.5236) * (r + 0.05), 2.93, Math.sin(i * 0.5236) * (r + 0.05)]} size={[0.07, 0.15, 0.05]} rot={[0, -i * 0.5236, 0]} color="#8f9599" roughness={0.35} metalness={0.85} />)}
      {/* manway */}
      <group position={[0.02, 3.18, 0.62]} rotation={[0.42, 0, 0]}>
        <Tube at={[0, 0.06, 0]} r={0.27} h={0.16} sides={32} {...STAINLESS} />
        <Tube at={[0, 0.16, 0]} r={0.3} h={0.04} sides={32} {...STAINLESS} />
        <Bar from={[-0.12, 0.24, 0]} to={[0.12, 0.24, 0]} r={0.014} {...STAINLESS} />
        {[-0.12, 0.12].map((k) => <Bar key={k} from={[k, 0.17, 0]} to={[k, 0.24, 0]} r={0.014} {...STAINLESS} />)}
      </group>
      {/* agitator: seal housing, gearbox, motor with cooling fins */}
      <Tube at={[0, 3.42, 0]} r={0.2} top={0.14} h={0.18} {...STAINLESS} />
      <Box at={[0, 3.58, 0]} size={[0.32, 0.2, 0.32]} color={PALETTE.brand} roughness={0.4} metalness={0.2} />
      <Tube at={[0, 3.88, 0]} r={0.15} h={0.42} color={PALETTE.brand} roughness={0.4} metalness={0.2} />
      {Array.from({ length: 12 }, (_, i) => <Box key={i} at={[Math.cos(i * 0.5236) * 0.158, 3.88, Math.sin(i * 0.5236) * 0.158]} size={[0.03, 0.36, 0.026]} rot={[0, -i * 0.5236, 0]} color="#3b5110" roughness={0.45} metalness={0.2} />)}
      <Tube at={[0, 4.11, 0]} r={0.155} h={0.05} {...DARK_METAL} />
      {/* outlet valve */}
      <Tube at={[0, 0.5, 0]} r={0.05} h={0.3} {...STAINLESS} />
      <Tube at={[0, 0.42, 0]} r={0.08} h={0.08} {...STAINLESS} />
      <Bar from={[0, 0.42, 0.06]} to={[0, 0.5, 0.3]} r={0.013} color="#b3261e" roughness={0.4} />
      {/* sight glass, gauge, name plate */}
      <Tube at={[-0.62, 1.9, Math.sqrt(r * r - 0.62 * 0.62) + 0.05]} r={0.018} h={1.1} color="#e9f1f2" roughness={0.05} />
      {[1.38, 2.42].map((y) => <Box key={y} at={[-0.62, y, Math.sqrt(r * r - 0.62 * 0.62) + 0.03]} size={[0.07, 0.07, 0.1]} {...STAINLESS} />)}
      <Gauge at={[0.42, 2.4, Math.sqrt(r * r - 0.42 * 0.42) + 0.08]} />
      <Box at={[0, 1.75, r + 0.025]} size={[1.0, 0.3, 0.02]} color={PALETTE.brand} roughness={0.35} />
      <Sign text={label} position={[0, 1.75, r + 0.038]} width={0.96} height={0.24} color="#ffffff" px={150} />
    </group>
  );
}

/** Cosmetic bottle on the line: glass body, label, collar and cap. */
const PROFILE = [[0, 0], [0.052, 0], [0.057, 0.006], [0.057, 0.15], [0.05, 0.168], [0.026, 0.18], [0.024, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
function Line({ selfPos }: { selfPos: Me }) {
  const c = center(PLANT.conveyor), count = 30;
  const items = useRef<(THREE.Group | null)[]>([]);
  const slats = useRef<THREE.Texture>(null);
  const offset = useRef(0);
  const shapes = useMemo(() => ({
    glass: new THREE.LatheGeometry(PROFILE, 20),
    fill: new THREE.CylinderGeometry(0.051, 0.051, 0.135, 18),
    label: new THREE.CylinderGeometry(0.0578, 0.0578, 0.07, 20, 1, true),
    cap: new THREE.CylinderGeometry(0.03, 0.031, 0.055, 18),
  }), []);
  const belt = useMemo(() => {
    const k = document.createElement("canvas");
    k.width = 64;
    k.height = 8;
    const ctx = k.getContext("2d")!;
    ctx.fillStyle = "#4c5154";
    ctx.fillRect(0, 0, 64, 8);
    ctx.fillStyle = "#24282a";
    ctx.fillRect(0, 0, 5, 8);
    ctx.fillStyle = "#666c70";
    ctx.fillRect(5, 0, 3, 8);
    const t = new THREE.CanvasTexture(k);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(c.w / 0.085, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    slats.current = t;
    return t;
  }, [c.w]);
  useEffect(() => () => {
    belt.dispose();
    Object.values(shapes).forEach((g) => g.dispose());
  }, [belt, shapes]);
  useFrame((_, dt) => {
    offset.current = (offset.current + Math.min(dt, 0.1) * 0.45) % c.w;
    belt.offset.x = (-offset.current / 0.085) % 1;
    items.current.forEach((b, i) => {
      if (!b) return;
      const x = ((i * c.w) / count + offset.current) % c.w;
      b.position.x = -c.w / 2 + x;
      // filled after the filler (4 m from the start), capped after the capper (9 m)
      const [, fill, , cap] = b.children;
      if (fill) fill.visible = x > 4;
      if (cap) cap.visible = x > 9;
    });
  });
  const legs = Array.from({ length: 10 }, (_, i) => -c.w / 2 + 0.3 + (i * (c.w - 0.6)) / 9);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.9, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={LIVE}><planeGeometry args={[c.w, 0.36]} /><meshStandardMaterial map={belt} roughness={0.42} metalness={0.25} /></mesh>
      <Box at={[0, 0.8, 0]} size={[c.w, 0.16, 0.34]} {...STAINLESS} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box at={[0, 0.85, s * 0.2]} size={[c.w, 0.13, 0.03]} {...STAINLESS} />
          <Tube at={[0, 1.0, s * 0.1]} r={0.009} h={c.w} axis="x" sides={8} {...STAINLESS} />
          <Tube at={[0, 1.0, s * 0.42]} r={0.018} h={c.w} axis="x" sides={8} {...STAINLESS} />
          <Tube at={[0, 0.3, s * 0.4]} r={0.018} h={c.w - 0.6} axis="x" sides={8} {...STAINLESS} />
        </group>
      ))}
      {legs.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box at={[0, 0.5, s * 0.4]} size={[0.045, 1.0, 0.045]} {...STAINLESS} />
              <Tube at={[0, 0.02, s * 0.4]} r={0.045} top={0.03} h={0.04} {...RUBBER} />
              <Bar from={[0, 0.9, s * 0.21]} to={[0, 1.0, s * 0.1]} r={0.008} {...STAINLESS} />
            </group>
          ))}
          <Box at={[0, 0.72, 0]} size={[0.045, 0.04, 0.8]} {...STAINLESS} />
        </group>
      ))}
      {/* end rollers and the drive */}
      {[-1, 1].map((s) => <Tube key={s} at={[(s * c.w) / 2, 0.83, 0]} r={0.075} h={0.34} axis="z" {...DARK_METAL} />)}
      <Box at={[c.w / 2 - 0.35, 0.58, 0.34]} size={[0.34, 0.22, 0.2]} color="#30506e" roughness={0.4} metalness={0.3} />
      {Array.from({ length: count }, (_, i) => (
        <group key={i} userData={LIVE} ref={(el) => void (items.current[i] = el)} position={[0, 0.902, 0]}>
          <mesh geometry={shapes.glass}><meshStandardMaterial color="#f6fbfb" roughness={0.08} transparent opacity={0.34} depthWrite={false} /></mesh>
          <mesh geometry={shapes.fill} position={[0, 0.075, 0]}><meshStandardMaterial color={PRODUCT[i % 3]} roughness={0.3} /></mesh>
          <mesh geometry={shapes.label} position={[0, 0.08, 0]}><meshStandardMaterial color="#f3f0e6" roughness={0.55} /></mesh>
          <mesh geometry={shapes.cap} position={[0, 0.21, 0]}><meshStandardMaterial color="#c9a24c" roughness={0.24} metalness={0.85} /></mesh>
        </group>
      ))}
      <Machine selfPos={selfPos} x={-c.w / 2 + 4} label="FILLING" paint={PALETTE.brand}>
        <Tube at={[0, 2.62, 0]} r={0.34} h={0.5} sides={32} {...STAINLESS} />
        <Tube at={[0, 2.3, 0]} r={0.08} top={0.34} h={0.16} sides={32} {...STAINLESS} />
        <Box at={[0, 1.66, 0]} size={[1.0, 0.09, 0.14]} {...STAINLESS} />
        {[-0.42, -0.21, 0, 0.21, 0.42].map((x) => (
          <group key={x}>
            <Tube at={[x, 1.5, 0]} r={0.03} h={0.26} {...STAINLESS} />
            <Tube at={[x, 1.32, 0]} r={0.011} top={0.022} h={0.14} {...STAINLESS} />
            <Bar from={[x, 1.7, 0]} to={[x * 0.3, 2.22, 0]} r={0.011} color="#dfe8ea" roughness={0.2} />
          </group>
        ))}
      </Machine>
      <Machine selfPos={selfPos} x={-c.w / 2 + 9} label="CAPPING" paint="#2f8f8a">
        <Tube at={[0, 1.72, 0]} r={0.3} h={0.12} sides={32} {...STAINLESS} />
        <Tube at={[0, 1.96, 0]} r={0.06} h={0.5} {...STAINLESS} />
        {[0, 1, 2, 3].map((k) => <Tube key={k} at={[Math.cos(k * 1.57 + 0.4) * 0.22, 1.5, Math.sin(k * 1.57 + 0.4) * 0.22]} r={0.035} h={0.36} {...STAINLESS} />)}
        <Tube at={[0.46, 2.66, 0]} r={0.12} top={0.36} h={0.4} sides={32} {...STAINLESS} />
        <Bar from={[0.4, 2.46, 0]} to={[0.1, 1.8, 0]} r={0.035} {...STAINLESS} />
      </Machine>
      <Box at={[-c.w / 2 + 6.68, 0.6, 0.445]} size={[2.7, 0.24, 0.012]} color="#2c3036" roughness={0.4} />
      <Sign text="FILLING & CAPPING LINE" position={[-c.w / 2 + 6.68, 0.6, 0.454]} width={2.6} height={0.2} color="#ffffff" px={120} />
    </group>
  );
}

/** Guarded station over the conveyor: steel frame, clear doors, head panel, touch screen, stack light. */
function Machine({ selfPos, x, label, paint, children }: { selfPos: Me; x: number; label: string; paint: string; children: ReactNode }) {
  const W = 1.7, D = 0.72;
  const group = useRef<THREE.Group>(null);
  // Like the racks: it steps aside for a guest right behind it.
  useFrame(() => {
    const me = selfPos.current, c = center(PLANT.conveyor);
    if (group.current) group.current.visible = !(me.z < c.z - 0.3 && me.z > c.z - 5 && Math.abs(me.x - c.x - x) < 1.5);
  });
  return (
    <group ref={group} userData={TOGGLED} position={[x, 0, 0]}>
      {[-1, 1].map((a) => [-1, 1].map((b) => (
        <group key={`${a}${b}`}>
          <Box at={[a * W / 2, 1.2, b * D]} size={[0.07, 2.4, 0.07]} {...STAINLESS} />
          <Tube at={[a * W / 2, 0.02, b * D]} r={0.06} top={0.04} h={0.04} {...RUBBER} />
        </group>
      )))}
      <Box at={[0, 2.24, 0]} size={[W + 0.07, 0.34, D * 2 + 0.07]} {...STAINLESS} />
      <Box at={[0, 2.24, D + 0.04]} size={[W + 0.07, 0.3, 0.012]} color={paint} roughness={0.35} />
      <Sign text={label} position={[0, 2.24, D + 0.048]} width={1.3} height={0.24} color="#ffffff" px={150} />
      <Box at={[0, 0.42, 0]} size={[W - 0.08, 0.6, D * 2 - 0.5]} {...STAINLESS} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, 1.55, s * D]}><boxGeometry args={[W - 0.07, 1.02, 0.01]} /><meshStandardMaterial color="#e4f0f2" transparent opacity={0.13} roughness={0.04} metalness={0.4} depthWrite={false} /></mesh>
          <Box at={[0, 1.02, s * D]} size={[W, 0.045, 0.05]} {...STAINLESS} />
          <Box at={[0, 1.55, s * D]} size={[0.035, 1.02, 0.03]} {...STAINLESS} />
          {[-0.09, 0.09].map((k) => <Box key={k} at={[k, 1.5, s * (D + 0.025)]} size={[0.02, 0.2, 0.03]} {...DARK_METAL} />)}
        </group>
      ))}
      {children}
      {/* operator screen on an arm */}
      <group position={[W / 2 + 0.2, 1.42, D + 0.08]} rotation={[-0.12, -0.25, 0]}>
        <Box at={[0, 0, 0]} size={[0.36, 0.28, 0.05]} {...DARK_METAL} />
        <mesh position={[0, 0.015, 0.027]}><planeGeometry args={[0.3, 0.2]} /><meshBasicMaterial color="#153a4c" /></mesh>
        {[0, 1, 2].map((i) => <mesh key={i} position={[-0.09 + i * 0.09, 0.05 - i * 0.02, 0.028]}><planeGeometry args={[0.07, 0.05 + i * 0.02]} /><meshBasicMaterial color={["#5ed38a", "#e9eff1", "#f2c04c"][i]} /></mesh>)}
        <Tube at={[0.13, -0.115, 0.03]} r={0.018} h={0.02} axis="z" color="#c4271f" roughness={0.4} />
      </group>
      <Bar from={[W / 2, 1.4, D]} to={[W / 2 + 0.18, 1.4, D + 0.05]} r={0.02} {...STAINLESS} />
      {/* stack light */}
      <Tube at={[W / 2 - 0.1, 2.5, D - 0.06]} r={0.014} h={0.2} {...DARK_METAL} />
      {["#2fae5c", "#d99a24", "#b7281f"].map((c, i) => <mesh key={c} position={[W / 2 - 0.1, 2.63 + i * 0.075, D - 0.06]}><cylinderGeometry args={[0.034, 0.034, 0.07, 16]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={i ? 0.05 : 1.6} roughness={0.25} /></mesh>)}
    </group>
  );
}

function Cabinets({ w, d, h, doors }: { w: number; d: number; h: number; doors: number }) {
  const each = (w - 0.04) / doors;
  return (
    <group>
      <Box at={[0, 0.05, -0.02]} size={[w - 0.06, 0.1, d - 0.1]} color="#3a3e41" />
      <Box at={[0, 0.1 + (h - 0.1) / 2, 0]} size={[w, h - 0.1, d - 0.04]} color="#eceeee" roughness={0.45} />
      {Array.from({ length: doors }, (_, i) => {
        const x = -w / 2 + 0.02 + each * (i + 0.5);
        return (
          <group key={i} position={[x, 0, d / 2 - 0.012]}>
            <Box at={[0, h - 0.13, 0]} size={[each - 0.014, 0.2, 0.022]} color="#f7f8f8" roughness={0.35} />
            <Box at={[0, (h - 0.24) / 2 + 0.06, 0]} size={[each - 0.014, h - 0.38, 0.022]} color="#f7f8f8" roughness={0.35} />
            <Bar from={[-0.08, h - 0.13, 0.035]} to={[0.08, h - 0.13, 0.035]} r={0.006} {...STAINLESS} />
            <Bar from={[(i % 2 ? -1 : 1) * (each / 2 - 0.06), h - 0.42, 0.035]} to={[(i % 2 ? -1 : 1) * (each / 2 - 0.06), h - 0.3, 0.035]} r={0.006} {...STAINLESS} />
          </group>
        );
      })}
    </group>
  );
}
export { Cabinets };

function QcBench() {
  const c = center(PLANT.qcBench), glass = <meshStandardMaterial color="#e2eff1" transparent opacity={0.14} roughness={0.04} metalness={0.4} depthWrite={false} />;
  return (
    <group position={[c.x, 0, c.z]}>
      <Cabinets w={c.w} d={c.d} h={0.88} doors={8} />
      <Box at={[0, 0.905, 0]} size={[c.w + 0.06, 0.05, c.d + 0.06]} color="#25282b" roughness={0.32} />
      {/* laminar hood */}
      <group position={[-1.5, 0.93, -0.05]}>
        <Box at={[0, 1.12, 0]} size={[2.1, 0.3, 1.0]} {...STAINLESS} />
        <Box at={[0, 0.48, -0.48]} size={[2.1, 0.98, 0.03]} {...STAINLESS} />
        {[-1.03, 1.03].map((x) => <mesh key={x} position={[x, 0.48, 0]}><boxGeometry args={[0.014, 0.98, 0.95]} />{glass}</mesh>)}
        <mesh position={[0, 0.68, 0.47]}><boxGeometry args={[2.06, 0.58, 0.012]} />{glass}</mesh>
        <Box at={[0, 0.96, 0.2]} size={[1.7, 0.012, 0.09]} color="#ffffff" />
        <mesh position={[0, 0.95, 0.2]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[1.7, 0.09]} /><meshBasicMaterial color="#f4faff" toneMapped={false} /></mesh>
      </group>
      {[0, 1, 2, 3].map((i) => <Bottle key={i} kind={i % 2 ? "jar" : "pump"} color={PRODUCT[i % 3]!} position={[-2.2 + i * 0.45, 0.93, 0]} />)}
      <group position={[1.5, 0.93, -0.2]}>
        <Box at={[0, 0.38, 0]} size={[0.92, 0.54, 0.035]} {...DARK_METAL} />
        <Box at={[0, 0.12, -0.03]} size={[0.06, 0.24, 0.03]} {...DARK_METAL} />
        <Box at={[0, 0.01, 0]} size={[0.3, 0.02, 0.2]} {...DARK_METAL} />
        <mesh position={[0, 0.385, 0.019]}><planeGeometry args={[0.88, 0.49]} /><meshBasicMaterial color="#10261d" /></mesh>
        <Sign text="PASS ✓" position={[0, 0.39, 0.024]} width={0.7} height={0.24} color="#7dffa0" px={170} />
        <Box at={[0, 0.012, 0.3]} size={[0.44, 0.022, 0.15]} color="#d8dadb" roughness={0.5} />
      </group>
      <Sign text="QUALITY CONTROL" position={[0, 0.5, c.d / 2 + 0.03]} width={2.4} height={0.24} color={PALETTE.brand} px={110} />
    </group>
  );
}

function PackingTable() {
  const c = center(PLANT.packing);
  return (
    <group position={[c.x, 0, c.z]}>
      <Box at={[0, 0.87, 0]} size={[c.w, 0.06, c.d]} color="#c9a77c" roughness={0.5} surface="photo-maple" />
      <Box at={[0, 0.81, 0]} size={[c.w - 0.12, 0.07, c.d - 0.12]} {...STAINLESS} />
      {[-1, -0.33, 0.33, 1].map((k) => [-1, 1].map((s) => <Box key={`${k}${s}`} at={[k * (c.w / 2 - 0.1), 0.4, s * (c.d / 2 - 0.1)]} size={[0.06, 0.8, 0.06]} {...STAINLESS} />))}
      <Box at={[0, 0.24, 0]} size={[c.w - 0.2, 0.03, c.d - 0.2]} {...STAINLESS} />
      {[-2.4, -1.75, -1.1, 0.7, 1.35, 2.3].map((x, i) => <Carton key={x} at={[x, 0.415, (i % 2 ? 0.35 : -0.25)]} size={[0.56, 0.32, 0.44]} tone={i} ry={0.04 * (i % 3)} />)}
      {[-2, -1.2, 1.4, 2.2].map((x, i) => <Carton key={x} at={[x, 1.08, i % 2 ? 0.3 : -0.3]} size={[0.6, 0.36, 0.45]} tone={i + 1} ry={0.05 * (i - 1.5)} />)}
      {[-0.4, 0, 0.4].map((x) => <Bottle key={x} kind="pump" color="#e9b7b0" position={[x, 0.9, 0.4]} />)}
      <Box at={[0, 0.62, c.d / 2 + 0.004]} size={[3.2, 0.24, 0.012]} color="#3f3427" roughness={0.45} />
      <Sign text="PACKAGING & LABELING" position={[0, 0.62, c.d / 2 + 0.013]} width={3} height={0.22} color="#ffffff" px={110} />
    </group>
  );
}

/** Racks would stand between the camera and a guest right behind them, so they step aside. */
function Rack({ box, seed, selfPos }: { box: BoxDef; seed: number; selfPos: Me }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const me = selfPos.current;
    if (group.current) group.current.visible = !(me.z < box.minZ && me.z > box.minZ - 4.5 && me.x > box.minX - 1.6 && me.x < box.maxX + 1.6);
  });
  return <group ref={group} userData={TOGGLED}><Racking box={box} levels={[1.5, 2.9]} upright="#33507d" beam="#d56a24" seed={seed} /></group>;
}

function Ceiling() {
  const { minX, maxX, minZ } = FLOOR_BOUNDS;
  return (
    <group>
      <Box at={[0, HEIGHT + 0.07, RUN.z]} size={[RUN.w + 1, 0.14, RUN.d + 1]} color="#dfe3e4" roughness={0.6} surface="photo-sheet" />
      {Array.from({ length: 6 }, (_, i) => minZ + 2.3 + i * 5.2).map((z) => (
        <group key={z}>
          {[0, -0.34].map((dy) => <Box key={dy} at={[0, HEIGHT - 0.06 + dy, z]} size={[RUN.w, 0.03, 0.2]} color="#c3c9cb" roughness={0.5} metalness={0.3} />)}
          <Box at={[0, HEIGHT - 0.23, z]} size={[RUN.w, 0.34, 0.02]} color="#c3c9cb" roughness={0.5} metalness={0.3} />
          {[minX + 0.12, maxX - 0.12].map((x) => <Box key={x} at={[x, HEIGHT / 2, z]} size={[0.2, HEIGHT, 0.2]} color="#c3c9cb" roughness={0.5} metalness={0.3} />)}
        </group>
      ))}
      {/* LED battens hanging below the beams */}
      {[-11, -3.7, 3.7, 11].map((x) => Array.from({ length: 5 }, (_, i) => minZ + 3 + i * 5.2).map((z) => (
        <group key={`${x}:${z}`}>
          <CeilingPanel at={[x, HEIGHT - 0.55, z]} w={0.34} d={3.2} power={30} />
          {[-1.2, 1.2].map((k) => <Tube key={k} at={[x, HEIGHT - 0.27, z + k]} r={0.008} h={0.52} sides={6} {...DARK_METAL} />)}
        </group>
      )))}
    </group>
  );
}

function Lines() {
  // x, z, length, turned
  return ([[0, 2.2, 30, 0], [0, -2.2, 22, 0], [7.5, 0, 4.4, 1]] as const).map(([x, z, len, turn], i) => (
    <mesh key={i} position={[x, 0.0065, z]} rotation={[-Math.PI / 2, 0, turn ? Math.PI / 2 : 0]}><planeGeometry args={[len, 0.1]} /><Surface kind="photo-epoxy" color="#e3b02d" roughness={0.45} /></mesh>
  ));
}

export function RealPlant({ selfPos }: { selfPos: Me }) {
  return (
    <group>
      <RoomLight selfPos={selfPos} at={[0, 2.6, 2.8]} sun={0.8} mirror={0.75} />
      <RealShell
        height={HEIGHT}
        wall="#e6e9ea"
        ceiling={<Ceiling />}
        floor={
          <group>
            <mesh position={[0, 0, RUN.z]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[RUN.w + 1, RUN.d + 1]} /><Surface kind="photo-epoxy" color="#b9c0c2" roughness={0.34} /></mesh>
            <mesh position={[-1, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[30, 4.4]} /><Surface kind="photo-epoxy" color="#7f9c90" roughness={0.36} /></mesh>
          </group>
        }
      />
      <Lines />
      {PLANT.tanks.map((t, i) => <MixingTank key={i} x={t.x} z={t.z} label={`MIXING ${"ABC"[i]}`} />)}
      <Steam origins={PLANT.tanks.map((t) => [t.x + 0.02, 3.4, t.z + 0.7] as const)} />
      {/* product header from the tanks to the filler */}
      <Pipe points={[[-13, 3.3, -7.4], [-13, 4.35, -7.4], [-4.2, 4.35, -7.4], [-4.2, 4.35, -1.6], [-8, 4.35, -1.6], [-8, 4.35, 0], [-8, 2.85, 0]]} />
      {[-9, -5].map((x) => <Pipe key={x} points={[[x, 3.3, -7.4], [x, 4.35, -7.4]]} />)}
      {[-12, -6.8].map((x) => <Bar key={x} from={[x, 4.35, -7.4]} to={[x, HEIGHT, -7.4]} r={0.01} {...DARK_METAL} />)}
      <Line selfPos={selfPos} />
      <QcBench />
      <PackingTable />
      {PLANT.racks.map((r, i) => <Rack key={i} box={r} seed={57 + i * 13} selfPos={selfPos} />)}
      <RealForklift at={[PLANT.forklift.x, 0, PLANT.forklift.z]} ry={-0.6} paint="#e0aa22" />
      <Pallet at={[PLANT.forklift.x - 0.76, 0.1, PLANT.forklift.z - 1.14]} ry={-0.6} w={1.05} d={0.95} />
      {/* certificates on the west wall */}
      <group position={[-15.99, 0, 3]} rotation={[0, Math.PI / 2, 0]}>
        <Box at={[0, 2.2, 0.02]} size={[4.1, 2.3, 0.04]} color="#c9ccce" roughness={0.35} metalness={0.7} />
        <Box at={[0, 2.2, 0.03]} size={[4, 2.2, 0.04]} color="#2e4600" roughness={0.5} />
        <Sign text="CPKB GRADE A" position={[0, 2.7, 0.055]} width={3.4} height={0.45} color="#ffffff" px={140} />
        <Sign text="ISO 22716 · ISO 9001" position={[0, 2.05, 0.055]} width={3.4} height={0.35} color="#d8f3e6" px={110} />
        <Sign text="Wajib hairnet & jas di area produksi" position={[0, 1.5, 0.055]} width={3.4} height={0.26} color="#ffe9a8" px={70} />
      </group>
      <Sign text="PRODUKSI · LANTAI 3" position={[2, 3.9, -10.97]} width={5} height={0.5} color={PALETTE.brand} px={120} />
    </group>
  );
}
