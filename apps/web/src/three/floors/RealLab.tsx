import { FLOOR_BOUNDS, LAB, type TableDef } from "@mmivf/shared";
import { useMemo } from "react";
import * as THREE from "three";
import { Surface } from "../surfaces";
import { Bottle, PALETTE, Sign, WALL_HEIGHT } from "../Building";
import { Bar, Box, CeilingPanel, center, DARK_METAL, RUN, STAINLESS, Tube, type BoxDef, type V3 } from "./realParts";
import { Cabinets } from "./RealPlant";

/** Realistic parts of the lab floor, swapped in one by one by `Lab`; same plan and collision. */
const LIQUIDS = ["#e2a0ab", "#a8cfc5", "#e6cd92", "#b5a8d2", "#f2f0ea", "#a5c1da"];
const v = LAB.mezz.void;

/** Large polished porcelain tiles with the balcony opening cut out. */
export function Floor() {
  const geometry = useMemo(() => {
    const w = RUN.w / 2 + 0.5, n = -(FLOOR_BOUNDS.minZ - 0.5), s = -(RUN.z + RUN.d / 2);
    // Shape space is x = world x, y = -world z.
    const shape = new THREE.Shape([new THREE.Vector2(-w, s), new THREE.Vector2(w, s), new THREE.Vector2(w, n), new THREE.Vector2(-w, n)]);
    shape.holes.push(new THREE.Path([new THREE.Vector2(v.minX, -v.minZ + 1), new THREE.Vector2(v.maxX, -v.minZ + 1), new THREE.Vector2(v.maxX, -v.maxZ), new THREE.Vector2(v.minX, -v.maxZ)]));
    const g = new THREE.ShapeGeometry(shape);
    // The light map packs a face by its UVs: spread them over 0..1. `metricUVs` keeps its own.
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w) / (2 * w), (uv.getY(i) - s) / (n - s));
    return g;
  }, []);
  const joints = { color: "#b3b7b8", roughness: 0.8 };
  const south = RUN.z + RUN.d / 2;
  return (
    <group>
      <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}><Surface kind="photo-marble" color="#e9ebeb" roughness={0.2} /></mesh>
      {Array.from({ length: 26 }, (_, i) => -15.6 + i * 1.2).filter((x) => x < 16).map((x) => <mesh key={x} position={[x, 0.0022, (-8.35 + south) / 2]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.006, south + 8.35]} /><meshStandardMaterial {...joints} /></mesh>)}
      {Array.from({ length: 24 }, (_, i) => -8 + i * 1.2).map((z) => <mesh key={z} position={[0, 0.0022, z]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[RUN.w, 0.006]} /><meshStandardMaterial {...joints} /></mesh>)}
    </group>
  );
}

export function Ceiling() {
  const h = WALL_HEIGHT, grid = { color: "#d5d7d6", roughness: 0.6 };
  return (
    <group>
      <Box at={[0, h + 0.05, RUN.z]} size={[RUN.w + 1, 0.1, RUN.d + 1]} color="#f1f2f0" roughness={0.95} />
      {/* above the balcony opening, out to the lobby's far wall */}
      <Box at={[(v.minX + v.maxX) / 2, h + 0.05, -15.3]} size={[18.4, 0.1, 7.7]} color="#f1f2f0" roughness={0.95} />
      {Array.from({ length: 27 }, (_, i) => -15.6 + i * 1.2).map((x) => <Box key={x} at={[x, h - 0.002, RUN.z]} size={[0.022, 0.008, RUN.d]} {...grid} />)}
      {Array.from({ length: 27 }, (_, i) => -10.6 + i * 1.2).map((z) => <Box key={z} at={[0, h - 0.002, z]} size={[RUN.w, 0.008, 0.022]} {...grid} />)}
      {[-12.6, -4.2, 4.2].map((x) => [-4, 0.8, 5.6, 10.4, 16.4].map((z) => <CeilingPanel key={`${x}:${z}`} at={[x, h - 0.012, z]} w={1.17} d={1.17} power={18} />))}
      {[5.6, 10.4, 16.4].map((z) => <CeilingPanel key={z} at={[12.6, h - 0.012, z]} w={1.17} d={1.17} power={18} />)}
      {[1.8, 6.6].map((x) => <CeilingPanel key={x} at={[x, h - 0.012, -7.6]} w={1.17} d={0.57} power={16} color="#fff4e2" />)}
    </group>
  );
}

/** Island bench: cabinets, black epoxy top, steel reagent shelf. Glassware and microscope are props. */
export function Bench({ box, label }: { box: BoxDef; label: string }) {
  const c = center(box), back = -c.d / 2 + 0.14;
  return (
    <group position={[c.x, 0, c.z]}>
      <Cabinets w={c.w} d={c.d} h={0.9} doors={12} />
      <Box at={[0, 0.92, 0]} size={[c.w + 0.06, 0.045, c.d + 0.06]} color="#25282b" roughness={0.3} />
      {[-c.w / 2 + 0.05, -c.w / 6, c.w / 6, c.w / 2 - 0.05].map((x) => <Box key={x} at={[x, 1.38, back]} size={[0.035, 0.88, 0.035]} {...STAINLESS} />)}
      {[1.42, 1.79].map((y) => <Box key={y} at={[0, y, back]} size={[c.w, 0.022, 0.27]} {...STAINLESS} />)}
      {[1.5, 1.87].map((y) => <Bar key={y} from={[-c.w / 2 + 0.05, y, back + 0.13]} to={[c.w / 2 - 0.05, y, back + 0.13]} r={0.005} {...STAINLESS} />)}
      {Array.from({ length: 26 }, (_, i) => <Bottle key={i} kind={i % 4 === 0 ? "dropper" : i % 4 === 2 ? "tube" : "jar"} color={LIQUIDS[(i * 5) % 6]!} cap={i % 3 ? "#e9eaea" : "#33383b"} position={[-c.w / 2 + 0.3 + i * ((c.w - 0.6) / 25), i % 2 ? 1.431 : 1.801, back + ((i * 7) % 3) * 0.03 - 0.03]} scale={0.62} />)}
      <Box at={[0, 0.79, c.d / 2 + 0.018]} size={[2.2, 0.17, 0.01]} color="#f7f8f8" roughness={0.35} />
      <Sign text={label} position={[0, 0.79, c.d / 2 + 0.026]} width={2.1} height={0.17} color={PALETTE.brand} px={76} />
    </group>
  );
}

/** Climate chambers along the west wall: insulated doors with windows, sample shelves inside. */
export function Chambers() {
  const c = center(LAB.stability), n = 4, w = c.d / n, dep = c.w;
  return (
    <group>
      <group position={[c.x, 0, c.z]} rotation={[0, Math.PI / 2, 0]}>
        {Array.from({ length: n }, (_, i) => (
          <group key={i} position={[-c.d / 2 + w * (i + 0.5), 0, 0]}>
            {/* a hollow cabinet, so the shelves are really inside */}
            <Box at={[0, 1.15, -dep / 2 + 0.03]} size={[w - 0.04, 2.1, 0.06]} color="#eef0f0" roughness={0.35} />
            {[-1, 1].map((s) => <Box key={s} at={[s * (w / 2 - 0.05), 1.15, 0]} size={[0.06, 2.1, dep]} color="#e4e7e8" roughness={0.35} />)}
            <Box at={[0, 2.29, 0]} size={[w - 0.04, 0.24, dep]} color="#e4e7e8" roughness={0.35} />
            <Box at={[0, 0.16, 0]} size={[w - 0.04, 0.2, dep]} color="#d5d9da" roughness={0.4} />
            {[-1, 1].map((a) => [-1, 1].map((b) => <Tube key={`${a}${b}`} at={[a * (w / 2 - 0.12), 0.03, b * (dep / 2 - 0.1)]} r={0.03} h={0.06} {...DARK_METAL} />))}
            <mesh position={[0, 2.15, 0.15]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[w - 0.3, 0.12]} /><meshBasicMaterial color="#eaf6ff" toneMapped={false} /></mesh>
            {[0.62, 1.12, 1.62].map((y, k) => (
              <group key={y}>
                <Box at={[0, y, 0]} size={[w - 0.16, 0.012, dep - 0.2]} {...STAINLESS} />
                {[0, 1, 2, 3, 4].map((j) => <Bottle key={j} kind={(["jar", "pump", "tube"] as const)[(i + k) % 3]!} color={LIQUIDS[(i * 2 + k + j) % 6]!} position={[-0.42 + j * 0.21, y + 0.008, 0.12]} scale={0.78} />)}
              </group>
            ))}
            {/* door */}
            <group position={[0, 1.2, dep / 2 + 0.03]}>
              {[-1, 1].map((s) => <Box key={s} at={[s * (w / 2 - 0.11), 0, 0]} size={[0.16, 1.9, 0.06]} color="#eef0f0" roughness={0.3} />)}
              {[-1, 1].map((s) => <Box key={s} at={[0, s * 0.87, 0]} size={[w - 0.3, 0.16, 0.06]} color="#eef0f0" roughness={0.3} />)}
              <mesh><boxGeometry args={[w - 0.34, 1.62, 0.02]} /><meshStandardMaterial color="#cfe6ec" transparent opacity={0.16} roughness={0.04} metalness={0.4} depthWrite={false} /></mesh>
              {[-1, 1].map((s) => <Box key={s} at={[s * (w / 2 - 0.2), 0, 0.025]} size={[0.018, 1.58, 0.02]} color="#2a2d30" roughness={0.8} />)}
              <Bar from={[w / 2 - 0.1, -0.22, 0.075]} to={[w / 2 - 0.1, 0.22, 0.075]} r={0.013} {...STAINLESS} />
              {[-0.2, 0.2].map((y) => <Bar key={y} from={[w / 2 - 0.1, y, 0.02]} to={[w / 2 - 0.1, y, 0.075]} r={0.01} {...STAINLESS} />)}
            </group>
            <Box at={[0, 2.29, dep / 2 + 0.006]} size={[0.5, 0.15, 0.014]} color="#101a1d" roughness={0.2} />
            <Sign text={`${25 + i * 5}.0 °C`} position={[0, 2.29, dep / 2 + 0.015]} width={0.44} height={0.12} color="#6fe0c4" px={190} />
          </group>
        ))}
      </group>
      <Sign text="STABILITY TEST" position={[c.x + dep / 2 + 0.35, 2.75, c.z]} rotation={[0, 0.85, 0]} width={3.4} height={0.38} color={PALETTE.brand} px={130} />
    </group>
  );
}

export function Desk({ box, label, mood }: { box: BoxDef; label: string; mood: string[] }) {
  const c = center(box);
  return (
    <group position={[c.x, 0, c.z]}>
      <Box at={[0, 0.735, 0]} size={[c.w, 0.04, c.d]} color="#d0ae83" roughness={0.45} surface="photo-maple" />
      {[-c.w / 2 + 0.12, 0, c.w / 2 - 0.12].map((x) => (
        <group key={x}>
          {[-1, 1].map((s) => <Box key={s} at={[x, 0.36, s * (c.d / 2 - 0.08)]} size={[0.05, 0.71, 0.05]} {...DARK_METAL} />)}
          <Box at={[x, 0.69, 0]} size={[0.05, 0.05, c.d - 0.16]} {...DARK_METAL} />
          <Box at={[x, 0.025, 0]} size={[0.05, 0.05, c.d - 0.16]} {...DARK_METAL} />
        </group>
      ))}
      <Box at={[0, 0.5, -c.d / 2 + 0.1]} size={[c.w - 0.3, 0.38, 0.018]} color="#dfe1e0" roughness={0.5} />
      {[-1.4, 0, 1.4].map((x, i) => (
        <group key={x} position={[x, 0.756, -0.2]}>
          <Box at={[0, 0.36, 0]} size={[0.8, 0.47, 0.022]} {...DARK_METAL} />
          <mesh position={[0, 0.365, 0.012]}><planeGeometry args={[0.77, 0.435]} /><meshBasicMaterial color="#f1f2f0" /></mesh>
          {/* what is on screen: the mood colours as a layout */}
          <mesh position={[-0.19, 0.365, 0.0135]}><planeGeometry args={[0.32, 0.37]} /><meshBasicMaterial color={mood[i % mood.length]} /></mesh>
          {[0, 1].map((k) => <mesh key={k} position={[0.09, 0.46 - k * 0.19, 0.0135]}><planeGeometry args={[0.17, 0.16]} /><meshBasicMaterial color={mood[(i + k + 1) % mood.length]} /></mesh>)}
          {[0, 1, 2, 3, 4].map((k) => <mesh key={k} position={[0.27, 0.52 - k * 0.07, 0.0135]}><planeGeometry args={[0.13, 0.018]} /><meshBasicMaterial color="#8c9296" /></mesh>)}
          <Box at={[0, 0.09, -0.03]} size={[0.045, 0.18, 0.025]} color="#a9adb0" roughness={0.3} metalness={0.85} />
          <Box at={[0, 0.006, 0]} size={[0.24, 0.012, 0.18]} color="#a9adb0" roughness={0.3} metalness={0.85} />
        </group>
      ))}
      <Bottle kind="pump" color={mood[0]!} position={[-2.1, 0.756, 0.25]} />
      <Bottle kind="tube" color={mood[1]!} position={[2.1, 0.756, 0.25]} />
      <Sign text={label} position={[0, 0.5, -c.d / 2 + 0.111]} width={2.1} height={0.24} color={PALETTE.brand} px={100} />
    </group>
  );
}

/** Moulded shell chair on a steel sled base; seat top at `h`. */
function ShellChair({ at, ry, h }: { at: V3; ry: number; h: number }) {
  const back = useMemo(() => {
    // Seat curving up into the backrest, as one bent sheet.
    const side = new THREE.CatmullRomCurve3([[0.23, 0.005], [0.12, -0.008], [-0.08, -0.014], [-0.18, 0.02], [-0.225, 0.12], [-0.25, 0.27], [-0.275, 0.42]].map(([z, y]) => new THREE.Vector3(0, y!, z!)));
    const g = new THREE.PlaneGeometry(1, 1, 10, 22), p = g.getAttribute("position"), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, t = p.getY(i) + 0.5;
      side.getPoint(t, q);
      const rise = Math.max(0, (t - 0.45) / 0.55), half = 0.225 - 0.05 * rise - (t > 0.88 ? (t - 0.88) * 0.45 : 0) - (t < 0.07 ? (0.07 - t) * 0.5 : 0), curl = u * u * 0.035;
      p.setXYZ(i, u * half, q.y + curl * (1 - rise), q.z + curl * rise * 1.4);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <mesh geometry={back} position={[0, h, 0]}><meshStandardMaterial color="#eef0ee" roughness={0.42} side={THREE.DoubleSide} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Bar from={[s * 0.16, h - 0.02, 0.15]} to={[s * 0.21, 0.012, 0.21]} r={0.011} {...STAINLESS} />
          <Bar from={[s * 0.16, h - 0.02, -0.12]} to={[s * 0.21, 0.012, -0.21]} r={0.011} {...STAINLESS} />
          <Bar from={[s * 0.21, 0.012, 0.21]} to={[s * 0.21, 0.012, -0.21]} r={0.011} {...STAINLESS} />
          <Bar from={[s * 0.16, h - 0.022, 0.15]} to={[s * 0.16, h - 0.022, -0.12]} r={0.011} {...STAINLESS} />
        </group>
      ))}
      <Bar from={[-0.16, h - 0.022, 0.02]} to={[0.16, h - 0.022, 0.02]} r={0.011} {...STAINLESS} />
    </group>
  );
}

export function RoundTable({ table }: { table: TableDef }) {
  const owner = table.id === "owner", r = owner ? 0.85 : 0.95;
  return (
    <group position={[table.x, 0, table.z]}>
      <Tube at={[0, 0.735, 0]} r={r} h={0.032} sides={56} {...(owner ? { color: "#6d4f38", roughness: 0.38, surface: "photo-walnut" as const } : { color: "#f1f1ee", roughness: 0.28 })} />
      <Tube at={[0, 0.71, 0]} r={r - 0.05} top={r - 0.005} h={0.02} sides={56} color={owner ? "#4d3828" : "#dcddd9"} roughness={0.4} />
      <Tube at={[0, 0.36, 0]} r={0.045} h={0.7} {...(owner ? DARK_METAL : STAINLESS)} />
      <Tube at={[0, 0.02, 0]} r={0.34} top={0.31} h={0.028} sides={40} {...(owner ? DARK_METAL : STAINLESS)} />
      <Tube at={[0, 0.05, 0]} r={0.1} top={0.05} h={0.04} {...(owner ? DARK_METAL : STAINLESS)} />
      {/* the owner's leather chairs are props */}
      {!owner && table.seats.map((s, i) => <ShellChair key={i} at={[s.x - table.x, 0, s.z - table.z]} ry={s.ry} h={table.seatHeight - 0.03} />)}
      <Bottle kind="dropper" color="#cfd9b2" position={[0.2, 0.752, 0]} scale={0.8} />
      <Bottle kind="jar" color="#f4f2ec" position={[-0.25, 0.752, 0.15]} scale={0.8} />
    </group>
  );
}

export function LegalDesk() {
  const c = center(LAB.legalDesk);
  return (
    <group position={[c.x, 0, c.z]}>
      <Box at={[0, 0.05, -0.02]} size={[c.w - 0.08, 0.1, c.d - 0.12]} color="#2b2e30" />
      {/* panelled front with shadow gaps */}
      <Box at={[0, 0.54, -0.01]} size={[c.w - 0.03, 0.88, c.d - 0.04]} color="#2c3b0d" roughness={0.6} />
      {[-2, -1, 0, 1, 2].map((i) => <Box key={i} at={[i * (c.w / 5), 0.54, c.d / 2 - 0.02]} size={[c.w / 5 - 0.012, 0.86, 0.03]} color={PALETTE.brand} roughness={0.42} />)}
      <Box at={[0, 1.0, 0]} size={[c.w + 0.06, 0.04, c.d + 0.06]} color="#ece8dc" roughness={0.25} surface="photo-marble" />
      {[-1.6, -0.8, 1.2].map((x, i) => (
        <group key={x} position={[x, 1.02, 0.05]} rotation={[0, 0.08 * (i - 1), 0]}>
          {Array.from({ length: 4 + i * 3 }, (_, k) => <Box key={k} at={[Math.sin(k * 2.3 + i) * 0.012, 0.009 + k * 0.017, Math.cos(k * 1.7) * 0.01]} size={[0.23, 0.015, 0.31]} color={k % 4 === 3 ? ["#a8b77c", "#c9b37a", "#8fa3b3"][i] : "#f4f3ee"} roughness={0.8} />)}
        </group>
      ))}
      <Sign text="LEGAL · BPOM · HALAL · HKI" position={[0, 0.6, c.d / 2 + 0.002]} width={3.6} height={0.3} color="#f2e8c9" px={110} />
    </group>
  );
}

/** Frameless balustrade: laminated panes in a floor channel with a steel handrail. */
export function GlassRail({ position, rotation, length }: { position: V3; rotation: V3; length: number }) {
  const panes = Math.max(1, Math.round(length / 1.4)), w = length / panes;
  return (
    <group position={position} rotation={rotation}>
      {Array.from({ length: panes }, (_, i) => (
        <mesh key={i} position={[-length / 2 + w * (i + 0.5), 0.56, 0]}>
          <boxGeometry args={[w - 0.016, 0.96, 0.018]} />
          <meshStandardMaterial color="#d7e8e6" transparent opacity={0.15} roughness={0.03} metalness={0.4} depthWrite={false} />
        </mesh>
      ))}
      <Box at={[0, 0.05, 0]} size={[length, 0.1, 0.06]} {...STAINLESS} />
      <Tube at={[0, 1.07, 0]} r={0.024} h={length} axis="x" {...STAINLESS} />
      {Array.from({ length: panes }, (_, i) => <Box key={i} at={[-length / 2 + w * (i + 0.5), 1.04, 0]} size={[0.07, 0.03, 0.03]} {...STAINLESS} />)}
    </group>
  );
}

/** The owner's ceiling lights; its roof is part of the shell that hides, so they hang free. */
export function OwnerCeiling() {
  return [-13, -8.7, -4.4].map((x) => (
    <group key={x}>
      {[-0.5, 0.5].map((k) => <Bar key={k} from={[x + k, 3.0, -9]} to={[x + k, WALL_HEIGHT, -9]} r={0.006} {...DARK_METAL} />)}
      <CeilingPanel at={[x, 3.0, -9]} w={1.17} d={0.57} power={20} color="#fff0da" />
    </group>
  ));
}

/** Tall ceramic planter; the plant in it is a prop. */
export function Planter({ x, z, pot }: { x: number; z: number; pot: string }) {
  return (
    <group position={[x, 0, z]}>
      <Tube at={[0, 0.25, 0]} r={0.2} top={0.29} h={0.5} sides={36} color={pot} roughness={0.42} surface="photo-plaster" />
      <Tube at={[0, 0.462, 0]} r={0.265} h={0.02} sides={28} color="#6b5442" roughness={1} surface="photo-soil" />
    </group>
  );
}
