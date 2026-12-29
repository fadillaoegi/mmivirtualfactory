import { ELEVATOR_DOOR, FLOOR_BOUNDS, MEETING_TABLES, ROOF, ROOF_PLANTS, tr, type Lang } from "@mmivf/shared";
import { useMemo, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { getLogoTexture } from "../Avatar";
import { Sign } from "../Building";
import { Leaves } from "../foliage";
import { KeyLight } from "../KeyLight";
import { CityView } from "../Props";
import { SelfEnvironment } from "../SelfEnvironment";
import { Splash } from "../sprites";
import { Surface } from "../surfaces";
import { Bar, Box, center, DARK_METAL, STAINLESS, Tube, type BoxDef, type V3 } from "./realParts";
import { random } from "./realWarehouse";

/** Realistic roof garden at dusk; same plan and collision as `Rooftop`. Plants and chairs are props. */
const B = FLOOR_BOUNDS;
const W = B.maxX - B.minX;
/** The deck runs on behind the camera, which may stand beyond the south edge. */
const SOUTH = 21;
const TEAK = "#a57b55";

function Edge() {
  const long = SOUTH - B.minZ, mid = (SOUTH + B.minZ) / 2;
  const sides = [{ at: [0, B.minZ - 0.2] as const, len: W + 0.8, turn: 0 }, { at: [B.minX - 0.2, mid] as const, len: long, turn: Math.PI / 2 }, { at: [B.maxX + 0.2, mid] as const, len: long, turn: Math.PI / 2 }];
  return sides.map(({ at: [x, z], len, turn }, i) => {
    const panes = Math.round(len / 1.6), w = len / panes;
    return (
      <group key={i} position={[x, 0, z]} rotation={[0, turn, 0]}>
        <Box at={[0, 0.3, 0]} size={[len, 0.6, 0.34]} color="#cfcbc3" roughness={0.9} surface="photo-cement" />
        <Box at={[0, 0.63, 0]} size={[len, 0.05, 0.42]} color="#dedbd4" roughness={0.75} surface="photo-cement" />
        {Array.from({ length: panes }, (_, k) => (
          <mesh key={k} position={[-len / 2 + w * (k + 0.5), 1.12, 0]}>
            <boxGeometry args={[w - 0.09, 0.8, 0.014]} />
            <meshStandardMaterial color="#c9dadd" transparent opacity={0.13} roughness={0.03} metalness={0.5} depthWrite={false} />
          </mesh>
        ))}
        {Array.from({ length: panes + 1 }, (_, k) => <Box key={k} at={[-len / 2 + w * k, 1.1, 0]} size={[0.045, 0.92, 0.045]} {...STAINLESS} />)}
        <Tube at={[0, 1.57, 0]} r={0.025} h={len} axis="x" {...STAINLESS} />
      </group>
    );
  });
}

/** Lawn ring round the fountain with an edging of cut stone. */
function Lawn() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}><circleGeometry args={[3.36, 72]} /><Surface kind="photo-grass" color="#6f8a4a" roughness={1} relief={1.6} /></mesh>
      {Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2;
        return <Box key={i} at={[Math.cos(a) * 3.43, 0.025, Math.sin(a) * 3.43]} size={[0.13, 0.07, 0.465]} rot={[0, -a, 0]} color="#b9b4aa" roughness={0.9} surface="photo-cement" />;
      })}
    </group>
  );
}

function Fountain({ basin }: { basin: (radius: number) => ReactNode }) {
  const r = ROOF.fountain.r;
  const bowl = useMemo(() => new THREE.LatheGeometry([[r - 0.02, 0], [r + 0.03, 0.03], [r - 0.03, 0.1], [r - 0.06, 0.4], [r + 0.02, 0.48], [r + 0.04, 0.53], [r + 0.02, 0.57], [r - 0.13, 0.58], [r - 0.16, 0.54], [r - 0.17, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 64), [r]);
  const stem = useMemo(() => new THREE.LatheGeometry([[0.3, 0.4], [0.27, 0.55], [0.14, 0.68], [0.1, 0.86], [0.13, 1.0], [0.34, 1.1], [0.42, 1.18], [0.4, 1.21], [0.2, 1.15], [0.06, 1.16], [0.05, 1.3], [0, 1.32]].map(([x, y]) => new THREE.Vector2(x, y)), 40), []);
  return (
    <group position={[ROOF.fountain.x, 0, ROOF.fountain.z]}>
      {[bowl, stem].map((g, i) => <mesh key={i} geometry={g}><Surface kind="photo-cement" color="#d6d0c4" roughness={0.8} /></mesh>)}
      {basin(r - 0.15)}
      <Splash origin={[0, 1.36, 0]} drop={0.83} reach={1.05} />
      {/* underwater lamps */}
      <pointLight position={[0, 0.62, 0.7]} intensity={1.6} distance={4} decay={2} color="#ffd9a6" />
    </group>
  );
}

/** Teak planter: boards on a dark steel frame, filled with soil. */
function Planter({ box, index, lang }: { box: BoxDef; index: number; lang: Lang }) {
  const c = center(box), plant = ROOF_PLANTS[index]!, along = c.w > c.d;
  const rows = [0, 1, 2, 3].map((i) => 0.09 + i * 0.155 + 0.07);
  const lavender = useMemo(() => {
    if (plant.id !== "lavender") return [];
    const r = random(77), out: { at: V3; seed: number }[] = [];
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) out.push({ at: [-c.w / 2 + 0.3 + (i + 0.5) * ((c.w - 0.6) / 9) + (r() - 0.5) * 0.1, 0.6, -c.d / 2 + 0.3 + (k + 0.5) * ((c.d - 0.6) / 3) + (r() - 0.5) * 0.1], seed: Math.floor(r() * 50) + 1 });
    return out;
  }, [plant.id, c.w, c.d]);
  return (
    <group position={[c.x, 0, c.z]}>
      {rows.map((y) => (
        <group key={y}>
          {[-1, 1].map((s) => <Box key={s} at={[0, y, s * (c.d / 2 - 0.02)]} size={[c.w, 0.145, 0.035]} color={TEAK} roughness={0.72} surface="photo-walnut" />)}
          {[-1, 1].map((s) => <Box key={s} at={[s * (c.w / 2 - 0.02), y, 0]} size={[0.035, 0.145, c.d - 0.08]} color={TEAK} roughness={0.72} surface="photo-walnut" />)}
        </group>
      ))}
      {[-1, 1].map((a) => [-1, 1].map((b) => <Box key={`${a}${b}`} at={[a * (c.w / 2 - 0.015), 0.36, b * (c.d / 2 - 0.015)]} size={[0.06, 0.72, 0.06]} {...DARK_METAL} />))}
      {[-1, 1].map((s) => <Box key={s} at={[0, 0.715, s * (c.d / 2 - 0.02)]} size={[c.w + 0.03, 0.025, 0.09]} color="#8d6746" roughness={0.6} surface="photo-walnut" />)}
      {[-1, 1].map((s) => <Box key={s} at={[s * (c.w / 2 - 0.02), 0.715, 0]} size={[0.09, 0.025, c.d - 0.06]} color="#8d6746" roughness={0.6} surface="photo-walnut" />)}
      <mesh position={[0, 0.61, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[c.w - 0.07, c.d - 0.07]} /><Surface kind="photo-soil" color="#5b4636" roughness={1} relief={1.5} /></mesh>
      {lavender.map((p, i) => (
        <group key={i} position={p.at}>
          <Leaves kind="ovate" position={[0, 0.13, 0]} radius={[0.17, 0.13, 0.17]} count={11} size={0.2} seed={p.seed} color="#7f8f70" />
          <Leaves kind="lavender" position={[0, 0.3, 0]} radius={[0.17, 0.06, 0.17]} count={9} size={0.34} seed={p.seed} color="#8f7fc0" />
        </group>
      ))}
      <group position={along ? [0, 0.4, c.d / 2 + 0.012] : [c.w / 2 + 0.012, 0.4, 0]} rotation={[0, along ? 0 : Math.PI / 2, 0]}>
        <Box at={[0, 0, 0]} size={[1.3, 0.24, 0.02]} color="#2a2c2b" roughness={0.45} />
        <Sign text={tr(plant.name, lang)} position={[0, 0, 0.0125]} width={1.24} height={0.2} color="#f2ecdd" px={104} />
      </group>
    </group>
  );
}

function LiftHouse() {
  const z = ELEVATOR_DOOR.z - 1.5;
  return (
    <group position={[ELEVATOR_DOOR.x, 0, z]}>
      <Box at={[0, 1.8, 0]} size={[5, 3.6, 3]} color="#d9d4ca" roughness={0.9} surface="photo-plaster" />
      <Box at={[0, 3.68, 0.1]} size={[5.5, 0.16, 3.5]} color="#3a3f42" roughness={0.5} metalness={0.5} />
      <Box at={[0, 3.56, 0.1]} size={[5.3, 0.08, 3.3]} color="#a57b55" roughness={0.6} surface="photo-walnut" />
      <Box at={[0, 0.08, 1.51]} size={[5, 0.16, 0.03]} color="#55595a" roughness={0.7} />
      {/* wall lamps either side of the door */}
      {[-2, 2].map((x) => (
        <group key={x} position={[x, 2.2, 1.56]}>
          <Box at={[0, 0, 0]} size={[0.09, 0.26, 0.09]} {...DARK_METAL} />
          {[-0.14, 0.14].map((y) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[0.07, 0.015, 0.07]} /><meshBasicMaterial color="#ffe2b0" toneMapped={false} /></mesh>)}
          <pointLight position={[0, -0.2, 0.2]} intensity={2.4} distance={5} decay={2} color="#ffd4a0" />
        </group>
      ))}
    </group>
  );
}

function Pergola() {
  const bulbs = useMemo(() => {
    const out: V3[] = [];
    for (const z of [-3.2, -1.1, 1.1, 3.2]) for (let i = 1; i < 12; i++) out.push([-3.2 + (i / 12) * 6.4, 3.02 - Math.sin((i / 12) * Math.PI) * 0.32, z]);
    return out;
  }, []);
  return (
    <group position={[8, 0, 5]}>
      {[-3.2, 3.2].map((x) => [-3.2, 3.2].map((z) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <Box at={[0, 1.55, 0]} size={[0.16, 3.0, 0.16]} color={TEAK} roughness={0.7} surface="photo-walnut" />
          <Box at={[0, 0.06, 0]} size={[0.22, 0.12, 0.22]} {...DARK_METAL} />
          <Bar from={[-Math.sign(x) * 0.05, 2.45, 0]} to={[-Math.sign(x) * 0.6, 3.02, 0]} r={0.035} color={TEAK} roughness={0.7} />
        </group>
      )))}
      {[-3.2, 3.2].map((z) => <Box key={z} at={[0, 3.13, z]} size={[7.0, 0.2, 0.11]} color={TEAK} roughness={0.7} surface="photo-walnut" />)}
      {Array.from({ length: 11 }, (_, i) => <Box key={i} at={[-3.2 + i * 0.64, 3.3, 0]} size={[0.06, 0.16, 7.2]} color={TEAK} roughness={0.7} surface="photo-walnut" />)}
      {/* festoon lights on their cables */}
      {[-3.2, -1.1, 1.1, 3.2].map((z) => Array.from({ length: 12 }, (_, i) => {
        const y = (k: number) => 3.08 - Math.sin((k / 12) * Math.PI) * 0.32;
        return <Bar key={`${z}${i}`} from={[-3.2 + (i / 12) * 6.4, y(i), z]} to={[-3.2 + ((i + 1) / 12) * 6.4, y(i + 1), z]} r={0.006} color="#1b1c1d" />;
      }))}
      {bulbs.map((p, i) => (
        <group key={i} position={p}>
          <Tube at={[0, 0.045, 0]} r={0.018} h={0.04} sides={8} color="#1b1c1d" />
          <mesh><sphereGeometry args={[0.036, 10, 8]} /><meshBasicMaterial color="#ffd9a0" toneMapped={false} /></mesh>
        </group>
      ))}
      {[-1.6, 1.6].map((x) => <pointLight key={x} position={[x, 2.7, 0]} intensity={9} distance={8} decay={1.8} color="#ffc88a" />)}
      <Box at={[0, 2.86, 3.3]} size={[4.9, 0.42, 0.04]} color="#262827" roughness={0.45} />
      <Sign text="BEAUTYPRENEUR LOUNGE" position={[0, 2.86, 3.325]} width={4.7} height={0.38} color="#fdf1d2" px={100} />
    </group>
  );
}

/** Brand sign on a steel frame behind the north parapet. */
function RoofSign() {
  return (
    <group position={[-3, 0, B.minZ - 0.7]}>
      {[-6.4, -3.2, 0, 3.2, 4.6].map((x) => (
        <group key={x}>
          <Box at={[x, 1.75, -0.22]} size={[0.09, 3.5, 0.09]} {...DARK_METAL} />
          <Bar from={[x, 2.6, -0.24]} to={[x, 0.2, -1.3]} r={0.03} {...DARK_METAL} />
        </group>
      ))}
      {[2.2, 3.2].map((y) => <Box key={y} at={[-0.9, y, -0.16]} size={[11.6, 0.07, 0.07]} {...DARK_METAL} />)}
      <mesh position={[-5.75, 2.7, 0]}><planeGeometry args={[1.8, 1.8]} /><meshBasicMaterial map={getLogoTexture()} color="#e4e2da" transparent alphaTest={0.3} toneMapped={false} /></mesh>
      <pointLight position={[-5.75, 2.7, 0.8]} intensity={2} distance={4} color="#ffe6b0" />
      <Sign text="MASH MOSHEM" position={[0, 2.7, 0]} width={9.5} height={1.3} color="#fff4d8" glow="#e8ac52" px={200} />
    </group>
  );
}

export function RealRoof({ lang, selfPos, basin }: { lang: Lang; selfPos: RefObject<{ x: number; z: number }>; basin: (radius: number) => ReactNode }) {
  return (
    <group>
      <CityView />
      {/* dusk: cool light from the whole sky, a low warm sun behind the town */}
      <hemisphereLight args={["#a9bcdc", "#5a4f4a", 1.1]} />
      <KeyLight from={[0.42, 0.62, -0.5]} intensity={1.5} color="#ffcfa6" selfPos={selfPos} softness={6} />
      <directionalLight position={[-12, 14, 24]} intensity={0.75} color="#b9c8e6" />
      <SelfEnvironment at={[0, 2.4, 3.2]} intensity={0.7} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, (SOUTH + B.minZ) / 2]}><planeGeometry args={[W + 0.1, SOUTH - B.minZ]} /><Surface kind="photo-deck" color="#c4a68c" roughness={0.9} /></mesh>
      <Edge />
      <Lawn />
      <Fountain basin={basin} />
      <LiftHouse />
      <RoofSign />
      {ROOF.planters.map((p, i) => <Planter key={i} box={p} index={i} lang={lang} />)}
      <Pergola />
      {MEETING_TABLES[4].map((t) => (
        <group key={t.id} position={[t.x, 0, t.z]}>
          <Tube at={[0, 0.725, 0]} r={0.72} h={0.03} sides={48} color="#ebe9e3" roughness={0.3} />
          <Tube at={[0, 0.7, 0]} r={0.66} top={0.71} h={0.025} sides={48} color="#cfccc4" roughness={0.4} />
          <Tube at={[0, 0.36, 0]} r={0.035} h={0.68} {...DARK_METAL} />
          <Tube at={[0, 0.02, 0]} r={0.27} top={0.25} h={0.03} sides={32} {...DARK_METAL} />
          <Tube at={[0.2, 0.785, 0]} r={0.032} top={0.04} h={0.09} color="#f3efe6" roughness={0.3} />
          <Tube at={[0.2, 0.743, 0]} r={0.065} h={0.008} color="#f3efe6" roughness={0.3} />
        </group>
      ))}
    </group>
  );
}
