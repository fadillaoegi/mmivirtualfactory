import { useMemo } from "react";
import * as THREE from "three";
import { LIVE } from "../StaticBatch";
import { Bar, Box, center, DARK_METAL, RUBBER, Tube, type BoxDef, type V3 } from "./realParts";

/** Seeded random keeps every stack identical between renders and visitors. */
export function random(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const KRAFT = ["#c49a69", "#b78c5b", "#cda576", "#bd9562"];
const WOOD = "#b08d63";

/** Standard 1.2 x 1 m wooden pallet, 14 cm high. */
export function Pallet({ at, w = 1.2, d = 1, ry = 0 }: { at: V3; w?: number; d?: number; ry?: number }) {
  const boards = Math.round(d / 0.15);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      {Array.from({ length: boards }, (_, i) => <Box key={i} at={[0, 0.131, -d / 2 + (d / boards) * (i + 0.5)]} size={[w, 0.022, 0.1]} color={WOOD} roughness={0.85} surface="photo-maple" />)}
      {[-w / 2 + 0.06, 0, w / 2 - 0.06].map((x) => (
        <group key={x}>
          <Box at={[x, 0.011, 0]} size={[0.1, 0.022, d]} color="#9d7c55" roughness={0.9} surface="photo-maple" />
          {[-d / 2 + 0.07, 0, d / 2 - 0.07].map((z) => <Box key={z} at={[x, 0.066, z]} size={[0.1, 0.09, 0.13]} color="#a28058" roughness={0.9} surface="photo-maple" />)}
          <Box at={[x, 0.114, 0]} size={[0.1, 0.018, d]} color="#a28058" roughness={0.9} surface="photo-maple" />
        </group>
      ))}
    </group>
  );
}

export function Carton({ at, size, tone = 0, ry = 0 }: { at: V3; size: V3; tone?: number; ry?: number }) {
  return <Box at={at} size={size} rot={[0, ry, 0]} color={KRAFT[tone % KRAFT.length]} roughness={0.88} surface="cardboard" />;
}

/** Cartons of one size stacked on a pallet, with a few missing from the top layer. */
export function PalletLoad({ at, w, d, layers, seed, ry = 0 }: { at: V3; w: number; d: number; layers: number; seed: number; ry?: number }) {
  const cartons = useMemo(() => {
    const r = random(seed), out: { at: V3; size: V3; tone: number; ry: number }[] = [];
    const nx = Math.max(1, Math.round(w / 0.44)), nz = Math.max(1, Math.round(d / 0.42)), h = 0.3 + r() * 0.08, tone = Math.floor(r() * 4);
    for (let y = 0; y < layers; y++) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      if (y === layers - 1 && r() > 0.72) continue;
      out.push({ at: [(-0.5 + (i + 0.5) / nx) * w, 0.142 + h * (y + 0.5), (-0.5 + (k + 0.5) / nz) * d], size: [w / nx - 0.012, h - 0.004, d / nz - 0.012], tone, ry: (r() - 0.5) * 0.03 });
    }
    return out;
  }, [w, d, layers, seed]);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Pallet at={[0, 0, 0]} w={w + 0.06} d={d + 0.06} />
      {cartons.map((c, i) => <Carton key={i} {...c} />)}
    </group>
  );
}

/** Pallet racking along the longer side of `box`: perforated uprights with braces, box beams, wire decks. */
export function Racking({ box, levels, upright, beam, seed, layers = 3 }: { box: BoxDef; levels: readonly number[]; upright: string; beam: string; seed: number; layers?: number }) {
  const c = center(box), along = c.w >= c.d;
  const len = along ? c.w : c.d, dep = along ? c.d : c.w;
  const bays = Math.max(1, Math.round(len / 2.6)), bay = (len - 0.1) / bays;
  const top = levels.at(-1)! + 0.12, height = top + 0.25;
  const cells = useMemo(() => {
    const r = random(seed), per = Math.max(1, Math.floor((bay - 0.2) / 1.15));
    return Array.from({ length: bays }, (_, b) => [0, ...levels.slice(0, -1)].flatMap((y, l) => Array.from({ length: per }, (_, i) => ({
      x: -len / 2 + 0.05 + b * bay + 0.1 + ((bay - 0.2) / per) * (i + 0.5), y: l ? y + 0.045 : 0.005, w: Math.min(1.12, (bay - 0.2) / per - 0.1), layers: Math.max(1, layers - (r() > 0.6 ? 1 : 0)), seed: Math.floor(r() * 1e6) + 1, empty: r() > 0.9,
    })))).flat();
  }, [bays, bay, levels, seed, len, layers]);
  return (
    <group position={[c.x, 0, c.z]} rotation={[0, along ? 0 : Math.PI / 2, 0]}>
      {Array.from({ length: bays + 1 }, (_, i) => -len / 2 + 0.05 + i * bay).map((x) => (
        <group key={x}>
          {[-1, 1].map((s) => (
            <group key={s} position={[x, 0, s * (dep / 2 - 0.05)]}>
              <Box at={[0, height / 2, 0]} size={[0.09, height, 0.07]} color={upright} roughness={0.45} metalness={0.2} />
              {/* the rows of slots the beams hook into */}
              {[-0.02, 0.02].map((dx) => <Box key={dx} at={[dx, height / 2, s * 0.0355]} size={[0.012, height - 0.1, 0.002]} color="#22262b" />)}
              <Box at={[0, 0.006, 0]} size={[0.14, 0.012, 0.12]} color="#5b6065" metalness={0.6} roughness={0.5} />
            </group>
          ))}
          {Array.from({ length: Math.floor(height / 0.62) }, (_, k) => {
            const y = 0.2 + k * 0.6, z = dep / 2 - 0.08;
            return (
              <group key={k}>
                <Bar from={[x, y, -z]} to={[x, y, z]} r={0.014} color={upright} roughness={0.5} />
                {y + 0.6 < height && <Bar from={[x, y, k % 2 ? z : -z]} to={[x, y + 0.6, k % 2 ? -z : z]} r={0.014} color={upright} roughness={0.5} />}
              </group>
            );
          })}
        </group>
      ))}
      {levels.map((y) => (
        <group key={y}>
          {[-1, 1].map((s) => <Box key={s} at={[0, y - 0.055, s * (dep / 2 - 0.045)]} size={[len - 0.1, 0.11, 0.05]} color={beam} roughness={0.42} metalness={0.15} />)}
          {Array.from({ length: Math.round(len / 0.32) }, (_, i) => <Box key={i} at={[-len / 2 + 0.2 + i * 0.32, y + 0.006, 0]} size={[0.24, 0.014, dep - 0.12]} color="#8b9298" roughness={0.45} metalness={0.7} />)}
        </group>
      ))}
      {cells.map((p, i) => p.empty ? <Pallet key={i} at={[p.x, p.y, 0]} w={p.w} d={dep - 0.1} /> : <PalletLoad key={i} at={[p.x, p.y, 0]} w={p.w} d={dep - 0.16} layers={p.layers} seed={p.seed} />)}
    </group>
  );
}

function bodyGeometry(): THREE.ExtrudeGeometry {
  // Side view of the chassis and counterweight; +x is the rear.
  const s = new THREE.Shape();
  s.moveTo(-0.62, 0.2);
  s.lineTo(0.72, 0.2);
  s.quadraticCurveTo(0.98, 0.24, 1.0, 0.5);
  s.lineTo(0.97, 0.86);
  s.quadraticCurveTo(0.94, 1.02, 0.76, 1.02);
  s.lineTo(0.24, 1.0);
  s.quadraticCurveTo(0.14, 0.98, 0.1, 0.86);
  s.lineTo(0.06, 0.62);
  s.lineTo(-0.42, 0.56);
  s.lineTo(-0.62, 0.66);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.94, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -0.47);
  return g;
}

/** Counterbalance forklift. Local -z is the direction of the forks. */
export function RealForklift({ at, ry, paint }: { at: V3; ry: number; paint: string }) {
  const body = useMemo(bodyGeometry, []);
  return (
    // LIVE: its curved shell cannot be unwrapped for the baked light.
    <group position={at} rotation={[0, ry, 0]} userData={LIVE}>
      <group rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={body}><meshStandardMaterial color={paint} roughness={0.36} metalness={0.1} /></mesh>
        {/* grille and stripes on the counterweight */}
        {[0, 1, 2, 3, 4].map((i) => <Box key={i} at={[1.05, 0.72 - i * 0.055, 0]} size={[0.02, 0.022, 0.5]} color="#1a1b1c" />)}
        {[-0.32, 0.32].map((z) => <Tube key={z} at={[1.03, 0.9, z]} r={0.05} h={0.04} axis="x" color="#a3201c" roughness={0.3} />)}
      </group>
      {/* seat, steering column, lever */}
      <Box at={[0, 1.08, 0.36]} size={[0.5, 0.13, 0.48]} {...RUBBER} />
      <Box at={[0, 1.36, 0.6]} size={[0.48, 0.52, 0.12]} rot={[0.16, 0, 0]} {...RUBBER} />
      <Bar from={[0, 0.6, -0.42]} to={[0, 1.18, -0.16]} r={0.035} {...DARK_METAL} />
      <mesh position={[0, 1.2, -0.13]} rotation={[-0.95, 0, 0]}><torusGeometry args={[0.17, 0.016, 8, 24]} /><meshStandardMaterial color="#141516" roughness={0.6} /></mesh>
      <Bar from={[0.3, 0.7, -0.3]} to={[0.32, 1.05, -0.24]} r={0.012} {...DARK_METAL} />
      {/* overhead guard */}
      {[-0.46, 0.46].map((x) => (
        <group key={x}>
          <Bar from={[x, 0.6, -0.5]} to={[x, 2.12, -0.26]} r={0.032} {...DARK_METAL} />
          <Bar from={[x, 0.98, 0.78]} to={[x, 2.12, 0.6]} r={0.032} {...DARK_METAL} />
          <Bar from={[x, 2.12, -0.3]} to={[x, 2.12, 0.64]} r={0.032} {...DARK_METAL} />
        </group>
      ))}
      {[-0.26, -0.08, 0.1, 0.28, 0.46, 0.6].map((z) => <Box key={z} at={[0, 2.13, z]} size={[0.92, 0.03, 0.05]} {...DARK_METAL} />)}
      <Tube at={[0, 2.21, 0.5]} r={0.05} top={0.04} h={0.1} color="#e8871e" roughness={0.25} />
      {/* mast */}
      {[-0.34, 0.34].map((x) => (
        <group key={x}>
          <Box at={[x, 1.16, -0.76]} size={[0.07, 2.2, 0.13]} {...DARK_METAL} />
          <Box at={[x * 0.78, 1.12, -0.78]} size={[0.05, 2.1, 0.09]} color="#4d5256" roughness={0.35} metalness={0.8} />
        </group>
      ))}
      {[0.32, 1.3, 2.22].map((y) => <Box key={y} at={[0, y, -0.73]} size={[0.74, 0.08, 0.05]} {...DARK_METAL} />)}
      <Tube at={[0, 1.1, -0.74]} r={0.035} h={1.7} color="#b9bec2" roughness={0.2} metalness={0.9} />
      {/* carriage, load backrest, forks */}
      {[0.22, 0.52].map((y) => <Box key={y} at={[0, y, -0.86]} size={[0.98, 0.09, 0.05]} {...DARK_METAL} />)}
      {[-0.44, -0.22, 0, 0.22, 0.44].map((x) => <Box key={x} at={[x, 0.86, -0.86]} size={[0.03, 0.66, 0.03]} {...DARK_METAL} />)}
      <Box at={[0, 1.19, -0.86]} size={[0.98, 0.04, 0.04]} {...DARK_METAL} />
      {[-0.25, 0.25].map((x) => (
        <group key={x}>
          <Box at={[x, 0.34, -0.9]} size={[0.11, 0.56, 0.045]} color="#3b3f42" roughness={0.4} metalness={0.8} />
          <Box at={[x, 0.075, -1.42]} size={[0.11, 0.035, 1.05]} color="#55595c" roughness={0.35} metalness={0.85} />
        </group>
      ))}
      {/* wheels */}
      {([[-0.5, 0.27, -0.42], [0.5, 0.27, -0.42], [-0.47, 0.22, 0.68], [0.47, 0.22, 0.68]] as const).map(([x, r, z]) => (
        <group key={`${x}${z}`} position={[x, r, z]}>
          <Tube at={[0, 0, 0]} r={r} h={0.17} axis="x" sides={28} {...RUBBER} />
          <Tube at={[Math.sign(x) * 0.012, 0, 0]} r={r * 0.58} h={0.17} axis="x" color="#d9dbda" roughness={0.4} metalness={0.5} />
          <Tube at={[Math.sign(x) * 0.03, 0, 0]} r={r * 0.2} h={0.17} axis="x" {...DARK_METAL} />
        </group>
      ))}
      {[-0.36, 0.36].map((x) => <Tube key={x} at={[x, 1.92, -0.36]} r={0.06} h={0.06} axis="z" color="#f3f4ee" roughness={0.15} metalness={0.3} />)}
    </group>
  );
}

/** Flush wooden door in a steel frame, on a wall that faces +x; mirror with `side`. */
export function RealDoor({ side, w = 1.0, h = 2.12 }: { side: 1 | -1; w?: number; h?: number }) {
  const s = -side;
  return (
    <group>
      {[-1, 1].map((k) => <Box key={k} at={[s * 0.045, h / 2, k * (w / 2 + 0.045)]} size={[0.13, h, 0.09]} color="#6b6f70" roughness={0.45} metalness={0.35} />)}
      <Box at={[s * 0.045, h + 0.045, 0]} size={[0.13, 0.09, w + 0.18]} color="#6b6f70" roughness={0.45} metalness={0.35} />
      <Box at={[s * 0.03, h / 2, 0]} size={[0.05, h - 0.012, w - 0.012]} color="#8d6b4c" roughness={0.5} surface="photo-walnut" />
      <Box at={[s * 0.062, 0.14, 0]} size={[0.012, 0.24, w - 0.08]} color="#a9adaf" roughness={0.35} metalness={0.85} />
      <Box at={[s * 0.062, 1.03, w / 2 - 0.09]} size={[0.014, 0.2, 0.05]} color="#c4c7c8" roughness={0.25} metalness={0.9} />
      <Bar from={[s * 0.06, 1.05, w / 2 - 0.09]} to={[s * 0.12, 1.05, w / 2 - 0.09]} r={0.011} color="#c4c7c8" roughness={0.25} metalness={0.9} />
      <Bar from={[s * 0.115, 1.05, w / 2 - 0.09]} to={[s * 0.115, 1.05, w / 2 - 0.23]} r={0.011} color="#c4c7c8" roughness={0.25} metalness={0.9} />
      {[0.25, 1.06, 1.88].map((y) => <Tube key={y} at={[s * 0.06, y, -w / 2 + 0.004]} r={0.01} h={0.11} color="#c4c7c8" roughness={0.3} metalness={0.9} />)}
    </group>
  );
}
