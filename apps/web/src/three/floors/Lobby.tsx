import { LOBBY, MEETING_TABLES, type Box } from "@mmivf/shared";
import { Environment, Lightformer, MeshReflectorMaterial } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { LIVE } from "../StaticBatch";
import { useQuality } from "../quality";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { Sign } from "../Building";
import { LobbyAnnex } from "./LobbyAnnex";

type V3 = [number, number, number];
const CHARCOAL = "#292c2b";
const BRONZE = "#9e9280";
const HEIGHT = LOBBY.height;

// Three's area lights need their lookup textures before the first material compiles.
RectAreaLightUniformsLib.init();

/** Stable variation keeps marble and planting identical between renders. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function Block({ at, size, color = CHARCOAL, roughness = 0.7, metalness = 0 }: {
  at: V3; size: V3; color?: string; roughness?: number; metalness?: number;
}) {
  return <mesh position={at}><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={roughness} metalness={metalness} /></mesh>;
}

function Rod({ from, to, radius = 0.025, color = BRONZE, light = false }: {
  from: V3; to: V3; radius?: number; color?: string; light?: boolean;
}) {
  const { midpoint, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const direction = b.clone().sub(a);
    return {
      midpoint: a.add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
      length: direction.length(),
    };
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]);
  return (
    <mesh position={midpoint} quaternion={quaternion}>
      <cylinderGeometry args={[radius, radius, length, 6]} />
      <meshStandardMaterial color={color} metalness={light ? 0 : 0.55} roughness={0.35} emissive={light ? "#fff5dd" : "#000000"} emissiveIntensity={light ? 2.5 : 0} />
    </mesh>
  );
}

function makeMarble(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const rng = random(1936);
  ctx.fillStyle = "#121415";
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 85; i++) {
    const x = rng() * 1024, y = rng() * 1024, r = 40 + rng() * 200;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(118,122,124,${0.015 + rng() * 0.045})`);
    g.addColorStop(1, "rgba(16,18,19,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let vein = 0; vein < 26; vein++) {
    let x = rng() * 1200 - 100, y = rng() * 1024;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 17; j++) {
      x += (rng() - 0.25) * 85; y += 12 + rng() * 30;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(233,236,238,${0.22 + rng() * 0.5})`;
    ctx.lineWidth = 0.4 + rng() * 1.4; ctx.stroke();
  }
  ctx.strokeStyle = "rgba(205,209,211,0.28)";
  ctx.lineWidth = 0.9; ctx.strokeRect(0.5, 0.5, 1023, 1023);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 7); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function MarbleFloor() {
  const marble = useMemo(makeMarble, []);
  const width = useThree((s) => s.size.width);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const { tier } = useQuality();
  const mirror = useRef<THREE.Mesh>(null);
  const plain = useRef<THREE.Mesh>(null);
  useEffect(() => () => marble.dispose(), [marble]);
  // Both floor variants stay mounted and their shaders are compiled up front, so a quality
  // change swaps them instantly instead of stalling a frame on shader compilation.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const a = mirror.current, b = plain.current;
      if (!a || !b) return;
      const was = [a.visible, b.visible];
      a.visible = b.visible = true;
      try {
        gl.compile(scene, camera);
      } finally {
        [a.visible, b.visible] = was as [boolean, boolean];
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [gl, scene, camera]);
  return (
    <group>
      {/* The live reflection re-renders the whole lobby; the light tier keeps the polished marble without it. */}
      <mesh ref={mirror} userData={LIVE} visible={tier === "high"} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]}>
        <planeGeometry args={[32.4, 22.4]} />
        <MeshReflectorMaterial map={marble} color="#e0e1de" resolution={width < 700 ? 256 : 512} mirror={0.85} mixStrength={8} mixContrast={1.08} roughness={0.14} metalness={0.1} blur={[80, 24]} mixBlur={0.15} depthScale={0} />
      </mesh>
      <mesh ref={plain} userData={LIVE} visible={tier !== "high"} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]}>
        <planeGeometry args={[32.4, 22.4]} />
        <meshStandardMaterial map={marble} color="#e0e1de" roughness={0.14} metalness={0.1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, -4.75]}>
        <planeGeometry args={[11, 3.1]} /><meshStandardMaterial color="#d8d7cf" roughness={0.25} metalness={0.1} />
      </mesh>
      {Array.from({ length: 25 }, (_, i) => <Block key={i} at={[-5.28 + i * 0.44, 0.008, -4.75]} size={[0.21, 0.009, 2.85]} color="#26292a" roughness={0.22} />)}
      {[-6.2, -3.32].map((z) => <Block key={z} at={[0, 0.018, z]} size={[10.95, 0.012, 0.12]} color="#e4e3da" roughness={0.2} />)}
    </group>
  );
}

/** Dense planted surfaces use a single instanced draw call each. */
function LivingWall({ at, width, height, seed, rotation = 0 }: { at: V3; width: number; height: number; seed: number; rotation?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = Math.round(width * height * 68);
  const geometry = useMemo(() => {
    const leaf = new THREE.Shape();
    leaf.moveTo(0, -0.5);
    leaf.bezierCurveTo(-0.4, -0.15, -0.32, 0.3, 0, 0.5);
    leaf.bezierCurveTo(0.3, 0.25, 0.4, -0.15, 0, -0.5);
    return new THREE.ShapeGeometry(leaf, 4);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const rng = random(seed), dummy = new THREE.Object3D(), color = new THREE.Color();
    const greens = ["#173c21", "#2f572a", "#416831", "#6e7c3a", "#24472b", "#84966c", "#608074", "#455a37"];
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * width, y = rng() * height;
      dummy.position.set(x, y, 0.07 + rng() * 0.28);
      dummy.rotation.set((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.5, (rng() - 0.5) * 2.4);
      const scale = 0.14 + rng() * 0.31;
      dummy.scale.set(scale * (0.7 + rng() * 0.5), scale * (1.3 + rng()), scale);
      dummy.updateMatrix(); ref.current.setMatrixAt(i, dummy.matrix);
      const patch = Math.sin(x * 3 + seed) + Math.cos(y * 2.2);
      color.set(greens[patch > 1.1 ? 5 : Math.floor(rng() * greens.length)]!);
      ref.current.setColorAt(i, color);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [count, seed, width, height]);
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <Block at={[0, height / 2, -0.08]} size={[width + 0.14, height, 0.25]} color="#14271d" />
      <instancedMesh ref={ref} args={[geometry, undefined, count]}><meshStandardMaterial color="#ffffff" roughness={0.92} side={THREE.DoubleSide} /></instancedMesh>
    </group>
  );
}

function Vent({ at, width = 1.1 }: { at: V3; width?: number }) {
  return (
    <group position={at}>
      <Block at={[0, 0, 0]} size={[width, 0.3, 0.12]} color="#d1d0c7" />
      {[0, 1, 2, 3].map((i) => <Block key={i} at={[0, -0.09 + i * 0.06, 0.07]} size={[width - 0.12, 0.018, 0.02]} color="#656d69" />)}
    </group>
  );
}

/**
 * The tall north wall and everything mounted on it. It hides while the guest is in the service
 * annex behind it, so the follow camera (still south of the wall) keeps sight of the player.
 */
function NorthWall({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = selfPos.current.z > -11.05;
  });
  return (
    <group userData={LIVE} ref={group}>
      <Block at={[0, HEIGHT / 2, -11.25]} size={[32.5, HEIGHT, 0.5]} color="#2b2d2c" />
      {Array.from({ length: 17 }, (_, i) => <Block key={i} at={[-7 + i * 0.72, HEIGHT / 2, -10.87]} size={[0.63, HEIGHT - 0.2, 0.28]} color={i % 3 === 0 ? "#2f3130" : "#272a29"} />)}
      {[-6.95, -5.5, -4.05, -2.6, -1.15, 3.5, 4.85].map((x) => <Block key={x} at={[x, HEIGHT / 2, -10.57]} size={[0.09, HEIGHT - 0.12, 0.55]} color="#1c201e" />)}
      <LivingWall at={[1, 0.12, -10.35]} width={4} height={12.2} seed={14} />
      <group position={[-1.5, 6.3, -10.2]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.22, 0.22, 0.045, 32]} /><meshStandardMaterial color="#e3e5db" roughness={0.4} /></mesh>
        <Rod from={[0, 0, 0.03]} to={[0, 0.14, 0.03]} radius={0.008} color="#535b50" />
        <Rod from={[0, 0, 0.035]} to={[0.1, -0.06, 0.035]} radius={0.008} color="#535b50" />
      </group>
      <Block at={[9.8, 8.6, -10.9]} size={[8.8, 7.8, 0.25]} color="#202320" />
      {Array.from({ length: 49 }, (_, i) => <Block key={i} at={[5.6 + i * 0.17, 8.65, -10.54]} size={[0.045, 7.7, 0.38]} color={i % 3 === 0 ? "#b08f67" : "#6f5b44"} roughness={0.6} metalness={0.25} />)}
      <Block at={[9.9, 4.62, -9.95]} size={[9.2, 0.36, 2.3]} color="#222725" />
      <Block at={[5.38, 2.3, -10.05]} size={[0.38, 4.6, 2.2]} color="#222725" />
      <Block at={[14.65, 6.3, -10.4]} size={[0.55, 12.6, 1.1]} color="#1e2220" />
      {[6.3, 8.15, 10, 11.85].map((x) => <Vent key={x} at={[x, 5.32, -10.21]} />)}
      {["Your", "Success", "Is", "Our", "Greatest", "Achievement"].map((text, i) => <Sign key={text} text={text} position={[14.31, 10.8 - i * 1.08, -9.79]} width={1.05} height={0.24} color={i === 1 ? "#f0d9a0" : "#e2ded0"} px={86} />)}
    </group>
  );
}

function Architecture() {
  return (
    <group>
      <mesh position={[0, HEIGHT + 0.12, 0]}><boxGeometry args={[32.4, 0.24, 22.4]} /><meshStandardMaterial color="#f2f2eb" emissive="#e9e9e0" emissiveIntensity={0.55} roughness={0.9} /></mesh>
      {[-12, -6, 0, 6, 12].map((x) => <Block key={x} at={[x, HEIGHT - 0.015, 0]} size={[0.015, 0.02, 22]} color="#d3d3cb" />)}
      {[-8, -2, 4, 10].map((z) => [-8, -4, 0, 4, 8].map((x) => (
        <group key={`${x}:${z}`}>
          <Block at={[x, HEIGHT - 0.03, z]} size={[0.34, 0.04, 0.2]} color="#181e1b" />
          <Block at={[x - 0.07, HEIGHT - 0.056, z]} size={[0.06, 0.01, 0.07]} color="#eee8d7" />
          <Block at={[x + 0.07, HEIGHT - 0.056, z]} size={[0.06, 0.01, 0.07]} color="#eee8d7" />
        </group>
      )))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Block at={[side * 16.1, HEIGHT / 2, 0]} size={[0.2, HEIGHT, 22]} color="#a5b4af" roughness={0.25} />
          {[-10, -5, 0, 5, 10].map((z) => <Block key={z} at={[side * 15.94, HEIGHT / 2, z]} size={[0.12, HEIGHT, 0.12]} color="#242c28" metalness={0.35} />)}
          {[3.2, 7.2, 11.1].map((y) => <Block key={y} at={[side * 15.91, y, 0]} size={[0.12, 0.1, 22]} color="#242c28" />)}
          <LivingWall at={[side * 14.95, 0.05, -6.7]} width={1.65} height={12.35} seed={side === 1 ? 37 : 91} />
          <Block at={[side * 15.82, 1.55, 3.1]} size={[0.2, 3.1, 15.5]} color="#575b56" />
          {[-3.5, -0.6, 2.3, 5.2, 8.1].map((z) => <Block key={z} at={[side * 15.69, 1.55, z]} size={[0.02, 3.05, 0.024]} color="#303630" />)}
        </group>
      ))}
    </group>
  );
}

function WestMezzanine() {
  const b = LOBBY.westRooms;
  return (
    <group>
      <Block at={[-11.5, 2.15, -8.45]} size={[8.2, 4.3, 5.1]} color="#ada99c" />
      {[-14.6, -13.15, -11.7, -10.25, -8.8].map((x) => <Block key={x} at={[x, 2.15, b.maxZ + 0.015]} size={[0.025, 4.3, 0.025]} color="#76796e" />)}
      <Block at={[-12.55, 2.35, -5.78]} size={[1.65, 1.6, 0.065]} color="#202521" />
      {Array.from({ length: 7 }, (_, i) => <Rod key={i} from={[-13.24, 2.91 - i * 0.12, -5.73]} to={[-11.9 + i * 0.08, 1.78, -5.73]} color="#91978d" radius={0.013} />)}
      <Block at={[-11.53, 4.45, -8.3]} size={[9.05, 0.3, 5.6]} color="#bfc0b7" />
      <Block at={[-11.53, 7.65, -8.3]} size={[9.05, 0.16, 5.6]} color="#252d28" />
      <Block at={[-11.5, 6, -10.85]} size={[8.9, 3, 0.13]} color="#47534d" metalness={0.3} roughness={0.24} />
      <mesh position={[-11.55, 6.04, -5.47]}><planeGeometry args={[8.95, 2.9]} /><meshPhysicalMaterial color="#3c4441" transparent opacity={0.58} roughness={0.08} metalness={0.4} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      {[-15.9, -13.7, -11.5, -9.3, -7.1].map((x) => <Block key={x} at={[x, 6, -5.4]} size={[0.055, 3.2, 0.1]} color="#18231d" metalness={0.45} />)}
      {[4.7, 6.15, 7.55].map((y) => <Block key={y} at={[-11.5, y, -5.38]} size={[9, 0.055, 0.1]} color="#18231d" />)}
      <Block at={[-7.04, 6, -8.2]} size={[0.14, 3.3, 5.9]} color="#202823" />
      {[-14.4, -11.8, -9.2].map((x) => <Vent key={x} at={[x, 4.89, -5.28]} />)}
    </group>
  );
}

function TablePlant({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.22, 0.16, 0.1, 18]} /><meshStandardMaterial color="#c8c6b9" roughness={0.38} /></mesh>
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[Math.cos(i * 2.4) * 0.12, 0.15 + (i % 3) * 0.035, Math.sin(i * 2.4) * 0.12]} rotation={[0.3, i * 2.4, 0.5]} scale={[0.11, 0.05, 0.2]}><sphereGeometry args={[1, 6, 4]} /><meshStandardMaterial color={i % 2 ? "#658245" : "#8c9c61"} roughness={0.9} /></mesh>)}
    </group>
  );
}

function Chair({ at, rotation }: { at: V3; rotation: number }) {
  return (
    <group position={at} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.63, 0]} scale={[0.64, 0.14, 0.62]}><sphereGeometry args={[1, 20, 10]} /><meshStandardMaterial color="#e6e5dd" roughness={0.82} /></mesh>
      <mesh position={[0, 0.99, -0.015]} rotation={[0.12, 0, 0]}><cylinderGeometry args={[0.65, 0.52, 0.76, 28, 1, true, Math.PI / 2, Math.PI]} /><meshStandardMaterial color="#edede6" side={THREE.DoubleSide} roughness={0.85} /></mesh>
      {[-1, 1].map((x) => [-1, 1].map((z) => <Rod key={`${x}:${z}`} from={[x * 0.47, 0.05, z * 0.46]} to={[x * 0.36, 0.62, z * 0.32]} radius={0.036} color="#232b27" />))}
    </group>
  );
}

function Seating() {
  return (
    <group>
      {MEETING_TABLES[1].map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, 1, 0]}><cylinderGeometry args={[1.35, 1.35, 0.075, 48]} /><meshStandardMaterial color="#756a63" roughness={0.42} /></mesh>
          <mesh position={[0, 0.52, 0]}><cylinderGeometry args={[0.095, 0.16, 0.97, 16]} /><meshStandardMaterial color="#27302a" roughness={0.4} metalness={0.35} /></mesh>
          <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[0.55, 0.62, 0.1, 24]} /><meshStandardMaterial color="#252c28" metalness={0.4} roughness={0.4} /></mesh>
          <TablePlant at={[0, 1.05, 0]} />
          {p.seats.map((seat, j) => <Chair key={j} at={[seat.x - p.x, 0, seat.z - p.z]} rotation={seat.ry} />)}
        </group>
      ))}
    </group>
  );
}

/** Low light-stone display plinth in front of the living wall, like the photo's counter. */
function Desk({ box }: { box: Box }) {
  const width = box.maxX - box.minX, depth = box.maxZ - box.minZ;
  return (
    <group position={[(box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2]}>
      {/* two-tier light marble plinth with a shadow reveal at the base */}
      <Block at={[0, 0.05, 0]} size={[width - 0.3, 0.1, depth - 0.3]} color="#15181a" roughness={0.6} />
      <Block at={[0, 0.46, 0]} size={[width, 0.76, depth - 0.1]} color="#bfbdb4" roughness={0.32} />
      <Block at={[0, 0.87, 0]} size={[width + 0.08, 0.06, depth + 0.02]} color="#d2d0c7" roughness={0.18} />
      <Block at={[-width / 4, 0.24, depth / 2 + 0.3]} size={[width / 2.4, 0.42, 0.62]} color="#c8c6bd" roughness={0.3} />
      {/* small acrylic sign stand and product display on top */}
      <Block at={[-1.9, 1.07, 0.1]} size={[0.44, 0.32, 0.03]} color="#f4f2e9" />
      <Block at={[-1.9, 0.92, 0.12]} size={[0.5, 0.035, 0.14]} color="#23282a" />
      {[0.6, 1.0, 1.4].map((x, i) => (
        <mesh key={x} position={[x, 0.97, -0.05]}>
          <cylinderGeometry args={[0.045, 0.05, 0.14 + i * 0.03, 10]} />
          <meshStandardMaterial color={["#e8e4d8", "#435c10", "#c9b98a"][i] as string} roughness={0.3} />
        </mesh>
      ))}
      <Sign text="MASH MOSHEM" position={[-1.9, 1.07, 0.12]} width={0.4} height={0.1} color="#2c3226" px={60} />
    </group>
  );
}

/** Long floating white display platform south of the striped inlay, as in the photo. */
function Bench() {
  const b = LOBBY.bench, width = b.maxX - b.minX;
  return (
    <group position={[(b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2]}>
      <Block at={[0, 0.2, 0]} size={[width - 0.5, 0.4, 0.62]} color="#1a1e1f" roughness={0.5} />
      <Block at={[0, 0.47, 0]} size={[width, 0.15, 0.92]} color="#eceae2" roughness={0.24} />
      {/* small product vignettes on the platform */}
      {[-2.2, 0, 2.2].map((x, i) => (
        <group key={x} position={[x, 0.55, 0]}>
          <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.07, 0.08, 0.16, 10]} /><meshStandardMaterial color={["#435c10", "#ded7c3", "#8fae8b"][i] as string} roughness={0.3} /></mesh>
          <Block at={[0.22, 0.035, 0.08]} size={[0.14, 0.07, 0.1]} color="#f2efe6" />
        </group>
      ))}
    </group>
  );
}

/** Bonsai on a slim dark console table, like the one beside the slate wall in the photo. */
function Topiary({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <Block at={[0, 0.72, 0]} size={[0.95, 0.045, 0.6]} color="#23272a" roughness={0.35} metalness={0.3} />
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <Block key={`${sx}${sz}`} at={[sx * 0.42, 0.36, sz * 0.24]} size={[0.035, 0.72, 0.035]} color="#1c2022" metalness={0.4} />))}
      <mesh position={[0, 0.82, 0]}><cylinderGeometry args={[0.2, 0.26, 0.17, 18]} /><meshStandardMaterial color="#b9b6ab" roughness={0.4} /></mesh>
      {/* gnarled trunk with flat bonsai pads */}
      <Rod from={[0, 0.9, 0]} to={[0.14, 1.35, 0.03]} radius={0.035} color="#54483a" />
      <Rod from={[0.08, 1.2, 0.02]} to={[-0.22, 1.45, -0.05]} radius={0.022} color="#54483a" />
      {([[0.18, 1.44, 0.04, 0.3], [-0.26, 1.52, -0.06, 0.24], [0.0, 1.62, 0.0, 0.2]] as const).map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} scale={[s, s * 0.38, s * 0.82]}>
          <sphereGeometry args={[1, 8, 5]} />
          <meshStandardMaterial color={i % 2 ? "#33502f" : "#476338"} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function CeilingSculptures() {
  return (
    <group>
      {[-1, 1].map((side) => [-5.8, 1, 7.8].map((z, i) => {
        const x = side * (9.4 + (i % 2) * 0.65), y = 9.2 + i % 2;
        return <group key={`${side}:${z}`}>
          {[-2.4, 0, 2.4].map((dx, j) => <Rod key={dx} from={[x + dx, HEIGHT - 0.1, z - 0.6]} to={[x + dx, y + (j % 2) * 0.6, z - 0.6]} radius={0.009} color="#8c8f83" />)}
          <Rod from={[x - 3.7, y, z - 1.1]} to={[x + 3.3, y + 0.15, z + 0.2]} />
          <Rod from={[x - 3.7, y - 0.04, z - 1.1]} to={[x + 3.3, y + 0.11, z + 0.2]} radius={0.014} light />
          <Rod from={[x - 2, y + 1.2, z + 1.7]} to={[x + 2.2, y - 0.45, z - 2.3]} />
          <Rod from={[x - 1.3, y - 0.55, z - 2.8]} to={[x + 1.4, y + 1, z + 2.6]} />
          <Rod from={[x - 3, y + 0.8, z + 2.3]} to={[x + 3.4, y + 0.7, z + 1.5]} />
          <Rod from={[x - 3, y + 0.77, z + 2.3]} to={[x + 3.4, y + 0.67, z + 1.5]} radius={0.012} light />
          <Rod from={[x + 0.6, y - 0.9, z + 0.6]} to={[x + 0.6, y + 2, z + 0.6]} />
        </group>;
      }))}
      {/* central clusters so the rods read across the whole ceiling like the photo */}
      {([[0, 5.6, 9.9], [-2.4, -1.6, 10.3], [3.1, 2.4, 10.1]] as const).map(([x, z, y]) => (
        <group key={`${x}:${z}`}>
          {[-1.6, 1.2].map((dx) => <Rod key={dx} from={[x + dx, HEIGHT - 0.1, z]} to={[x + dx, y + 0.3, z]} radius={0.009} color="#8c8f83" />)}
          <Rod from={[x - 2.6, y, z - 0.8]} to={[x + 2.4, y + 0.2, z + 0.5]} />
          <Rod from={[x - 2.6, y - 0.04, z - 0.8]} to={[x + 2.4, y + 0.16, z + 0.5]} radius={0.013} light />
          <Rod from={[x - 1.4, y + 0.9, z + 1.2]} to={[x + 1.7, y - 0.5, z - 1.5]} />
        </group>
      ))}
    </group>
  );
}

/** Broadcast still for the lobby screen: presenter at a studio desk with a lower-third banner. */
function makeBroadcast(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  // studio background
  const bg = ctx.createLinearGradient(0, 0, 0, 360);
  bg.addColorStop(0, "#dfe6e4");
  bg.addColorStop(1, "#aebbb6");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);
  // backdrop panels
  ctx.fillStyle = "#435c10";
  ctx.fillRect(40, 30, 150, 260);
  ctx.fillStyle = "#37490d";
  ctx.fillRect(58, 30, 10, 260);
  ctx.fillStyle = "#f5f3ea";
  ctx.beginPath();
  ctx.arc(115, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#435c10";
  ctx.font = "800 30px Nunito, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("MM", 115, 101);
  ctx.fillStyle = "#c2cdc8";
  for (let i = 0; i < 4; i++) ctx.fillRect(430 + i * 46, 40, 8, 230);
  // presenter: hijab, face, blazer
  ctx.fillStyle = "#2e4600";
  ctx.beginPath();
  ctx.ellipse(330, 135, 52, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c9a184";
  ctx.beginPath();
  ctx.ellipse(330, 142, 32, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2e4600";
  ctx.fillRect(255, 195, 150, 36);
  ctx.fillStyle = "#435c10";
  ctx.beginPath();
  ctx.moveTo(330, 190);
  ctx.lineTo(420, 290);
  ctx.lineTo(240, 290);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f6f3e8";
  ctx.beginPath();
  ctx.moveTo(330, 206);
  ctx.lineTo(356, 290);
  ctx.lineTo(304, 290);
  ctx.closePath();
  ctx.fill();
  // studio desk
  ctx.fillStyle = "#c9b98a";
  ctx.fillRect(210, 282, 250, 50);
  ctx.fillStyle = "#b5a476";
  ctx.fillRect(210, 282, 250, 8);
  // lower-third banner
  ctx.fillStyle = "rgba(250,250,245,0.94)";
  ctx.fillRect(24, 300, 420, 40);
  ctx.fillStyle = "#fbbc34";
  ctx.fillRect(24, 300, 10, 40);
  ctx.fillStyle = "#26301d";
  ctx.font = "800 21px Nunito, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("MASH MOSHEM INDONESIA", 48, 318);
  ctx.fillStyle = "#6f7563";
  ctx.font = "600 14px Nunito, sans-serif";
  ctx.fillText("Maklon kosmetik · Beauty contract manufacturing", 48, 335);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function MediaScreen() {
  const broadcast = useMemo(makeBroadcast, []);
  useEffect(() => () => broadcast.dispose(), [broadcast]);
  return (
    <group position={[1, 5.1, -9.92]}>
      <Block at={[0, 0, 0]} size={[2.9, 1.65, 0.12]} color="#101513" roughness={0.24} />
      <mesh position={[0, 0, 0.069]}><planeGeometry args={[2.72, 1.53]} /><meshBasicMaterial map={broadcast} toneMapped={false} /></mesh>
    </group>
  );
}

/** Floor 1 reconstructed from the supplied 2026-11-14 lobby photograph. */
export function Lobby({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  return (
    <group>
      <ambientLight intensity={0.72} color="#f2f2ee" />
      <hemisphereLight args={["#f8f8f3", "#6e6f6a", 1.1]} />
      <directionalLight position={[-10, 11, 7]} intensity={2.3} color="#f7f7f2" />
      <directionalLight position={[15, 8, 2]} intensity={1.6} color="#f0f1f1" />
      <rectAreaLight position={[0, 11.8, 0]} rotation={[-Math.PI / 2, 0, 0]} width={23} height={15} intensity={3.1} color="#fdfbf2" />
      <Environment frames={1} resolution={128}>
        <Lightformer form="rect" position={[0, 8, 10]} scale={[22, 10, 1]} intensity={1.5} color="#f0f0ec" />
        <Lightformer form="rect" position={[-14, 6, 0]} rotation={[0, Math.PI / 2, 0]} scale={[18, 10, 1]} intensity={2} color="#f4f4ef" />
        <Lightformer form="rect" position={[14, 6, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[18, 10, 1]} intensity={2} color="#ebecE8" />
      </Environment>
      <MarbleFloor />
      <Architecture />
      <NorthWall selfPos={selfPos} />
      <LobbyAnnex selfPos={selfPos} />
      <WestMezzanine />
      <Desk box={LOBBY.reception} />
      <Bench />
      <Seating />
      {LOBBY.planters.map((p) => <Topiary key={`${p.x}:${p.z}`} at={[p.x, 0, p.z]} />)}
      <CeilingSculptures />
      <MediaScreen />
    </group>
  );
}
