import { ELEVATOR_DOOR, FLOOR_BOUNDS, ROOF, ROOF_PLANTS, MEETING_TABLES, tr, type Lang } from "@mmivf/shared";
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type RefObject } from "react";
import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { Leaves } from "../foliage";
import { REALISTIC } from "../realistic";
import { RealRoof } from "./RealRoof";
import { KeyLight } from "../KeyLight";
import { useQuality } from "../quality";
import { ParallaxHorizon, SkyDome, Skyline, SUN } from "../sky";
import { Splash } from "../sprites";
import { LIVE } from "../StaticBatch";
import { deckMaps, Surface, waterNormals } from "../surfaces";
import { PALETTE, Sign } from "../Building";
import { getLogoTexture } from "../Avatar";

type BoxDef = { minX: number; maxX: number; minZ: number; maxZ: number };
const center = (b: BoxDef) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ });

function Deck() {
  const w = FLOOR_BOUNDS.maxX - FLOOR_BOUNDS.minX;
  const d = FLOOR_BOUNDS.maxZ - FLOOR_BOUNDS.minZ;
  const deck = deckMaps(6, 8);
  return (
    <group>
      {/* roof slab */}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[w + 1.2, 0.6, d + 1.2]} />
        <meshStandardMaterial color="#cfc6bf" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[w + 1, d + 1]} />
        <meshStandardMaterial map={deck.map} normalMap={deck.normalMap} roughness={0.8} />
      </mesh>
      {/* grass patch around the fountain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <circleGeometry args={[3.4, 40]} />
        <Surface kind="stone" color="#7fa86a" roughness={1} />
      </mesh>
      {/* parapet with glass railing */}
      {[
        [0, FLOOR_BOUNDS.minZ - 0.3, w + 1.2, 0.6],
        [0, FLOOR_BOUNDS.maxZ + 0.3, w + 1.2, 0.6],
      ].map(([x, z, len, t], i) => (
        <group key={i}>
          <mesh position={[x as number, 0.4, z as number]}>
            <boxGeometry args={[len as number, 0.8, t as number]} />
            <Surface kind="plaster" color="#e7ded6" />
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
            <Surface kind="plaster" color="#e7ded6" />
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
        <Surface kind="plaster" color="#efe4da" />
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
        <Surface kind="wood" color={PALETTE.wood} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.71, 0]}>
        <boxGeometry args={[c.w - 0.15, 0.02, c.d - 0.15]} />
        <Surface kind="stone" color="#4e3a2a" roughness={1} />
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
                <mesh position={[0, 0.2, 0]}>
                  <icosahedronGeometry args={[0.19, 0]} />
                  <meshStandardMaterial color="#3f6640" flatShading />
                </mesh>
                <Leaves position={[0, 0.22, 0]} radius={[0.23, 0.22, 0.23]} count={16} size={0.27} seed={index * 7 + (i % 3) + 1} color={plant.id === "rose" || plant.id === "lavender" ? "#78ab6c" : plant.color} />
                {plant.id === "lavender" && <Leaves kind="lavender" position={[0, 0.47, 0]} radius={[0.17, 0.04, 0.17]} count={7} size={0.36} seed={i + 1} color={plant.color} />}
                {plant.id === "rose" &&
                  [0, 1, 2].map((k) => (
                    <mesh key={k} position={[Math.cos(k * 2.1) * 0.16, 0.42 + (k % 2) * 0.06, Math.sin(k * 2.1) * 0.16]}>
                      <icosahedronGeometry args={[0.07, 0]} />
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

/**
 * The basin's surface. The full tier mirrors the garden and sky in moving ripples (planar
 * reflection: the scene is rendered once more from below the water); the light tier keeps the
 * ripples only. Both stay mounted so a quality change is just a visibility switch.
 */
function Basin({ radius }: { radius: number }) {
  const { tier } = useQuality();
  const { mirror, plain, ripples } = useMemo(() => {
    const geometry = new THREE.CircleGeometry(radius, 40);
    const water = new Water(geometry, {
      textureWidth: 256,
      textureHeight: 256,
      waterNormals: waterNormals(),
      sunDirection: new THREE.Vector3(...SUN).normalize(),
      sunColor: REALISTIC ? "#e8b58e" : "#ffb98a",
      waterColor: REALISTIC ? "#2b4a55" : "#2f7f90",
      distortionScale: 0.35,
    });
    water.material.uniforms["size"]!.value = 42;
    const still = waterNormals().clone();
    still.repeat.set(2, 2);
    const flat = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#7cc6d8", roughness: 0.1, metalness: 0.2, normalMap: still }));
    return { mirror: water, plain: flat, ripples: still };
  }, [radius]);
  useEffect(
    () => () => {
      mirror.geometry.dispose();
      mirror.material.dispose();
      plain.material.dispose();
      ripples.dispose();
    },
    [mirror, plain, ripples],
  );
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    mirror.material.uniforms["time"]!.value += d * 0.6;
    ripples.offset.x = (ripples.offset.x + d * 0.05) % 1;
    ripples.offset.y = (ripples.offset.y + d * 0.03) % 1;
  });
  return (
    <group position={[0, 0.515, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <primitive object={mirror} visible={tier === "high"} userData={LIVE} />
      <primitive object={plain} visible={tier !== "high"} userData={LIVE} />
    </group>
  );
}

function Fountain() {
  const f = ROOF.fountain;
  return (
    <group position={[f.x, 0, f.z]}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[f.r, f.r + 0.1, 0.5, 32]} />
        <Surface kind="stone" color="#e9e2db" />
      </mesh>
      {/* raised rim that holds the water */}
      <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[f.r - 0.08, 0.08, 8, 40]} />
        <meshStandardMaterial color="#e9e2db" />
      </mesh>
      <Basin radius={f.r - 0.12} />
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.15, 0.25, 0.9, 12]} />
        <meshStandardMaterial color="#e9e2db" />
      </mesh>
      <Splash origin={[0, 1.38, 0]} drop={0.83} reach={1.15} />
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
            <Surface kind="wood" color={PALETTE.wood} />
          </mesh>
        ))}
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => (
          <mesh key={x} position={[x, 3.2, 0]}>
            <boxGeometry args={[0.12, 0.16, 6.8]} />
            <Surface kind="wood" color={PALETTE.wood} />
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
export function Rooftop({ lang, selfPos }: { lang: Lang; selfPos: RefObject<{ x: number; z: number }> }) {
  if (REALISTIC) return <RealRoof lang={lang} selfPos={selfPos} basin={(r) => <Basin radius={r} />} />;
  return (
    <group>
      <SkyDome />
      <ParallaxHorizon selfPos={selfPos} />
      <ambientLight intensity={0.55} color="#ffe2d2" />
      <hemisphereLight args={["#ffd2b8", "#5a4a6a", 0.8]} />
      {/* Evening sun from the visible disc's side (raised so shadows stay readable), plus sky fill
          on the sides that face the camera. */}
      <KeyLight from={[-0.62, 0.52, -0.42]} intensity={1.7} color="#ffb98a" selfPos={selfPos} />
      <directionalLight position={[-20, 10, 30]} intensity={0.9} color="#ffc9a4" />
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
