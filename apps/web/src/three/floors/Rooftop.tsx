import { ELEVATOR_DOOR, FLOOR_BOUNDS, ROOF, ROOF_PLANTS, MEETING_TABLES, tr, type Lang } from "@mmivf/shared";
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { LIVE } from "../StaticBatch";
import { PALETTE, Sign } from "../Building";
import { getLogoTexture } from "../Avatar";

type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

/** Seeded random so the skyline is the same for everyone. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function SunsetSky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: "varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `varying vec3 vPos;
          void main(){
            float h = vPos.y;
            vec3 top = vec3(0.16,0.12,0.30);
            vec3 mid = vec3(0.86,0.45,0.48);
            vec3 low = vec3(1.0,0.74,0.52);
            vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.6, h)) : mix(low, mid, smoothstep(-0.05, 0.12, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  return (
    <mesh material={material}>
      <sphereGeometry args={[220, 32, 16]} />
    </mesh>
  );
}

function Skyline() {
  const buildings = useMemo(() => {
    const r = rng(7);
    const list: { x: number; z: number; w: number; d: number; h: number; lit: boolean }[] = [];
    while (list.length < 110) {
      const a = r() * Math.PI * 2;
      const dist = 60 + r() * 95;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      // Our factory is the tallest building around: most towers stay below the parapet.
      const tall = r() > 0.85;
      list.push({ x, z, w: 4 + r() * 7, d: 4 + r() * 7, h: tall ? 20 + r() * 7 : 6 + r() * 12, lit: r() > 0.4 });
    }
    return list;
  }, []);
  return (
    <group position={[0, -18, 0]}>
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial
            color={i % 3 === 0 ? "#35283f" : "#2b2136"}
            roughness={0.95}
            emissive={b.lit ? "#ff9e66" : "#1d1628"}
            emissiveIntensity={b.lit ? 0.1 : 0.04}
          />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[500, 400]} />
        <meshStandardMaterial color="#3b2f49" />
      </mesh>
    </group>
  );
}

function Deck() {
  const w = FLOOR_BOUNDS.maxX - FLOOR_BOUNDS.minX;
  const d = FLOOR_BOUNDS.maxZ - FLOOR_BOUNDS.minZ;
  const tex = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#b88a63" : "#a87b56";
      ctx.fillRect(0, i * 32, 256, 32);
      ctx.fillStyle = "rgba(60,35,20,0.35)";
      ctx.fillRect(0, i * 32 + 30, 256, 2);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 3);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group>
      {/* roof slab */}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[w + 1.2, 0.6, d + 1.2]} />
        <meshStandardMaterial color="#cfc6bf" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[w + 1, d + 1]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      {/* grass patch around the fountain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <circleGeometry args={[3.4, 40]} />
        <meshStandardMaterial color="#7fa86a" roughness={1} />
      </mesh>
      {/* parapet with glass railing */}
      {[
        [0, FLOOR_BOUNDS.minZ - 0.3, w + 1.2, 0.6],
        [0, FLOOR_BOUNDS.maxZ + 0.3, w + 1.2, 0.6],
      ].map(([x, z, len, t], i) => (
        <group key={i}>
          <mesh position={[x as number, 0.4, z as number]}>
            <boxGeometry args={[len as number, 0.8, t as number]} />
            <meshStandardMaterial color="#e7ded6" />
          </mesh>
          <mesh position={[x as number, 1.25, z as number]}>
            <boxGeometry args={[len as number, 0.9, 0.05]} />
            <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.2} />
          </mesh>
        </group>
      ))}
      {[FLOOR_BOUNDS.minX - 0.3, FLOOR_BOUNDS.maxX + 0.3].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.4, 0]}>
            <boxGeometry args={[0.6, 0.8, d + 1.2]} />
            <meshStandardMaterial color="#e7ded6" />
          </mesh>
          <mesh position={[x, 1.25, 0]}>
            <boxGeometry args={[0.05, 0.9, d + 1.2]} />
            <meshStandardMaterial color={PALETTE.glass} transparent opacity={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Stair/elevator housing on the roof, with the lift door facing south. */
function LiftHouse() {
  return (
    <group position={[ELEVATOR_DOOR.x, 0, ELEVATOR_DOOR.z - 1.5]}>
      <mesh position={[0, 1.7, 0]}>
        <boxGeometry args={[5, 3.4, 3]} />
        <meshStandardMaterial color="#efe4da" />
      </mesh>
      <mesh position={[0, 3.5, 0]}>
        <boxGeometry args={[5.4, 0.2, 3.4]} />
        <meshStandardMaterial color={PALETTE.brand} />
      </mesh>
    </group>
  );
}

function Planter({ box, index, lang }: { box: BoxDef; index: number; lang: Lang }) {
  const c = center(box);
  const plant = ROOF_PLANTS[index] as (typeof ROOF_PLANTS)[number];
  const along = c.w > c.d;
  const n = Math.round((along ? c.w : c.d) / 0.7);
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[c.w, 0.7, c.d]} />
        <meshStandardMaterial color={PALETTE.wood} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.71, 0]}>
        <boxGeometry args={[c.w - 0.15, 0.02, c.d - 0.15]} />
        <meshStandardMaterial color="#4e3a2a" roughness={1} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const t = -0.5 + (i + 0.5) / n;
        const x = along ? t * (c.w - 0.4) : (i % 2 ? 0.25 : -0.25);
        const z = along ? (i % 2 ? 0.2 : -0.2) : t * (c.d - 0.4);
        return (
          <group key={i} position={[x, 0.72, z]}>
            {plant.id === "aloe" ? (
              [0, 1, 2, 3, 4].map((k) => (
                <mesh key={k} rotation={[0.5 * Math.cos(k * 1.3), k * 1.25, 0.5 * Math.sin(k * 1.3)]} position={[0, 0.25, 0]}>
                  <coneGeometry args={[0.06, 0.6, 4]} />
                  <meshStandardMaterial color={plant.color} flatShading />
                </mesh>
              ))
            ) : (
              <>
                <mesh position={[0, 0.22, 0]}>
                  <icosahedronGeometry args={[0.26, 0]} />
                  <meshStandardMaterial color={plant.id === "rose" || plant.id === "lavender" ? "#5f8f58" : plant.color} flatShading />
                </mesh>
                {(plant.id === "rose" || plant.id === "lavender") &&
                  [0, 1, 2].map((k) => (
                    <mesh key={k} position={[Math.cos(k * 2.1) * 0.16, 0.42 + (k % 2) * 0.06, Math.sin(k * 2.1) * 0.16]}>
                      {plant.id === "rose" ? <icosahedronGeometry args={[0.07, 0]} /> : <capsuleGeometry args={[0.03, 0.14, 2, 6]} />}
                      <meshStandardMaterial color={plant.color} flatShading />
                    </mesh>
                  ))}
              </>
            )}
          </group>
        );
      })}
      <Sign
        text={`${plant.icon} ${tr(plant.name, lang)}`}
        position={along ? [0, 0.4, c.d / 2 + 0.01] : [c.w / 2 + 0.01, 0.4, 0]}
        rotation={along ? [0, 0, 0] : [0, Math.PI / 2, 0]}
        width={2.2}
        height={0.3}
        color="#fff6ea"
        px={100}
      />
    </group>
  );
}

function Fountain() {
  const water = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (water.current) water.current.scale.y = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.08;
  });
  const f = ROOF.fountain;
  return (
    <group position={[f.x, 0, f.z]}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[f.r, f.r + 0.1, 0.5, 32]} />
        <meshStandardMaterial color="#e9e2db" />
      </mesh>
      <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[f.r - 0.15, 32]} />
        <meshStandardMaterial color="#7cc6d8" roughness={0.1} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.15, 0.25, 0.9, 12]} />
        <meshStandardMaterial color="#e9e2db" />
      </mesh>
      <mesh userData={LIVE} ref={water} position={[0, 1.45, 0]}>
        <coneGeometry args={[0.5, 0.5, 16, 1, true]} />
        <meshStandardMaterial color="#bfeaf5" transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      <Sparkles count={18} scale={[1.2, 1, 1.2]} position={[0, 1.4, 0]} size={2.4} speed={0.6} color="#dff7ff" />
    </group>
  );
}

function Lounge() {
  return (
    <group>
      {/* pergola */}
      <group position={[8, 0, 5]}>
        {[
          [-3.2, -3.2],
          [3.2, -3.2],
          [-3.2, 3.2],
          [3.2, 3.2],
        ].map(([x, z]) => (
          <mesh key={`${x}:${z}`} position={[x as number, 1.6, z as number]}>
            <boxGeometry args={[0.18, 3.2, 0.18]} />
            <meshStandardMaterial color={PALETTE.wood} />
          </mesh>
        ))}
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => (
          <mesh key={x} position={[x, 3.2, 0]}>
            <boxGeometry args={[0.12, 0.16, 6.8]} />
            <meshStandardMaterial color={PALETTE.wood} />
          </mesh>
        ))}
        <StringLights />
      </group>
      {MEETING_TABLES[4].map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh position={[0, 0.72, 0]}>
            <cylinderGeometry args={[0.8, 0.8, 0.05, 20]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <cylinderGeometry args={[0.06, 0.25, 0.72, 10]} />
            <meshStandardMaterial color={PALETTE.ink} />
          </mesh>
          {t.seats.map((seat, k) => {
            return (
              <mesh key={k} position={[seat.x - t.x, 0.42, seat.z - t.z]}>
                <boxGeometry args={[0.5, 0.12, 0.5]} />
                <meshStandardMaterial color={k % 2 ? PALETTE.mist : PALETTE.sage} />
              </mesh>
            );
          })}
          <mesh position={[0.2, 0.82, 0]}>
            <cylinderGeometry args={[0.07, 0.06, 0.16, 10]} />
            <meshStandardMaterial color="#f7f1e6" />
          </mesh>
        </group>
      ))}
      <Sign text="BEAUTYPRENEUR LOUNGE" position={[8, 3.65, 1.7]} width={5} height={0.5} color="#fdf6dc" glow="#fbbc34" px={110} />
    </group>
  );
}

function StringLights() {
  const bulbs = useMemo(() => {
    const out: [number, number, number][] = [];
    for (const z of [-3.2, -1.1, 1.1, 3.2]) {
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = -3.2 + t * 6.4;
        out.push([x, 3.05 - Math.sin(t * Math.PI) * 0.35, z]);
      }
    }
    return out;
  }, []);
  return (
    <group>
      {bulbs.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.06, 6, 4]} />
          <meshBasicMaterial color="#ffd89a" toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[0, 2.6, 0]} intensity={6} distance={9} color="#ffcf8f" />
    </group>
  );
}

/** Rooftop brand letters on the north parapet, lit at dusk. */
function RoofSign() {
  return (
    <group position={[-3, 0, FLOOR_BOUNDS.minZ - 0.4]}>
      {[-7.0, -4.5, 4.5].map((x) => (
        <mesh key={x} position={[x, 1.6, -0.2]}>
          <boxGeometry args={[0.12, 3.2, 0.12]} />
          <meshStandardMaterial color="#3a3a40" />
        </mesh>
      ))}
      {/* Company logo hangs beside the lettering, backlit like a lightbox. */}
      <mesh position={[-5.75, 2.7, 0]}>
        <planeGeometry args={[1.8, 1.8]} />
        <meshBasicMaterial map={getLogoTexture()} transparent alphaTest={0.3} toneMapped={false} />
      </mesh>
      <pointLight position={[-5.75, 2.7, 0.8]} intensity={3} distance={4} color="#ffe6b0" />
      <Sign text="MASH MOSHEM" position={[0, 2.7, 0]} width={9.5} height={1.3} color="#f5f0da" glow="#ffcf6a" px={200} />
    </group>
  );
}

/**
 * Rooftop Garden — wooden deck with botanical planters (ingredients used in cosmetics), a fountain,
 * the BeautyPreneur lounge under a pergola with string lights, and a sunset city view.
 */
export function Rooftop({ lang }: { lang: Lang }) {
  return (
    <group>
      <SunsetSky />
      <ambientLight intensity={0.55} color="#ffe2d2" />
      <hemisphereLight args={["#ffd2b8", "#5a4a6a", 0.8]} />
      <directionalLight position={[-20, 10, 30]} intensity={1.5} color="#ffb98a" />
      <Skyline />
      <Deck />
      <LiftHouse />
      <RoofSign />
      {ROOF.planters.map((p, i) => (
        <Planter key={i} box={p} index={i} lang={lang} />
      ))}
      <Fountain />
      <Lounge />
      <Sparkles count={60} scale={[30, 4, 20]} position={[0, 2.5, 0]} size={2} speed={0.2} color="#ffe6b0" />
    </group>
  );
}
