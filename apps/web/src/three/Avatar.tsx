import { COLORS, SKINS, type Look } from "@mmivf/shared";
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import * as THREE from "three";
import { LIVE, StaticBatch } from "./StaticBatch";
import { Headset } from "./Headset";

/** Mutable motion info written by whoever moves the avatar (0 = idle, 1 = full walk). */
export interface Motion {
  speed: number;
}

const HAIR = "#2b1d16";
const DENIM = "#3d5a80";
const DARK = "#2a2a33";
const WHITE = "#f4f4f2";

let logoTexture: THREE.Texture | null = null;
/** Shared chest-badge texture (public/mmi-logo.png); created lazily so tests never touch the DOM loader. */
export function getLogoTexture(): THREE.Texture {
  if (!logoTexture) {
    logoTexture = new THREE.TextureLoader().load("/mmi-logo.png");
    logoTexture.colorSpace = THREE.SRGBColorSpace;
    logoTexture.anisotropy = 4;
  }
  return logoTexture;
}

/** Round MMI logo patch worn on the left chest (the logo PNG is a circle inscribed in its square). */
function ChestBadge({ position, rotation }: { position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <mesh position={position} rotation={rotation}>
      <circleGeometry args={[0.042, 20]} />
      <meshStandardMaterial map={getLogoTexture()} transparent alphaTest={0.4} roughness={0.85} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

function Mat({ color, rough = 0.8, metal = 0, opacity = 1 }: { color: string; rough?: number; metal?: number; opacity?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={metal} flatShading transparent={opacity < 1} opacity={opacity} />;
}

/** Four flat sides give the male model a defined shoulder-to-waist silhouette. */
function TaperedBody({ top, bottom, height, depth, color, position }: {
  top: number;
  bottom: number;
  height: number;
  depth: number;
  color: string;
  position: [number, number, number];
}) {
  return (
    <group position={position} scale={[1, 1, depth / top]}>
      <mesh rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[top / Math.SQRT2, bottom / Math.SQRT2, height, 4]} />
        <Mat color={color} />
      </mesh>
    </group>
  );
}

/** Colours of each body part for an outfit. */
function outfitColors(look: Look) {
  const main = COLORS[look.color];
  switch (look.outfit) {
    case "labcoat":
      return { shirt: main, coat: WHITE, sleeve: WHITE, legs: DARK, coatLength: 0.55 };
    case "uniform":
      return { shirt: main, coat: null, sleeve: main, legs: main, coatLength: 0 };
    case "blazer":
      return { shirt: WHITE, coat: main, sleeve: main, legs: DARK, coatLength: 0.18 };
    case "apron":
      return { shirt: COLORS.cream, coat: null, sleeve: COLORS.cream, legs: DARK, coatLength: 0 };
    case "casual":
    default:
      return { shirt: main, coat: null, sleeve: main, legs: DENIM, coatLength: 0 };
  }
}

function Hair({ look }: { look: Look }) {
  const main = COLORS[look.color];
  switch (look.hair) {
    case "short":
      if (look.gender === "male") {
        return (
          <group>
            <mesh position={[0, 0.08, -0.025]} scale={[1.02, 0.72, 1.02]}>
              <sphereGeometry args={[0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <Mat color={HAIR} />
            </mesh>
            <mesh position={[-0.025, 0.22, 0.055]} rotation={[0.08, -0.12, -0.14]}>
              <boxGeometry args={[0.38, 0.12, 0.25]} />
              <Mat color={HAIR} />
            </mesh>
            {[-0.235, 0.235].map((x) => (
              <mesh key={x} position={[x, 0.025, -0.015]}>
                <boxGeometry args={[0.04, 0.12, 0.14]} />
                <Mat color={HAIR} />
              </mesh>
            ))}
          </group>
        );
      }
      return (
        <mesh position={[0, 0.06, -0.02]} scale={[1.06, 0.9, 1.08]}>
          <sphereGeometry args={[0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Mat color={HAIR} />
        </mesh>
      );
    case "long":
      return (
        <group>
          <mesh position={[0, 0.05, -0.02]} scale={[1.08, 0.95, 1.1]}>
            <sphereGeometry args={[0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Mat color={HAIR} />
          </mesh>
          <mesh position={[0, -0.18, -0.13]}>
            <boxGeometry args={[0.5, 0.5, 0.12]} />
            <Mat color={HAIR} />
          </mesh>
        </group>
      );
    case "bun":
      return (
        <group>
          <mesh position={[0, 0.05, -0.02]} scale={[1.06, 0.92, 1.08]}>
            <sphereGeometry args={[0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Mat color={HAIR} />
          </mesh>
          <mesh position={[0, 0.24, -0.16]}>
            <icosahedronGeometry args={[0.11, 1]} />
            <Mat color={HAIR} />
          </mesh>
        </group>
      );
    case "curly":
      return (
        <group>
          {[
            [0, 0.2, 0],
            [0.15, 0.14, 0.04],
            [-0.15, 0.14, 0.04],
            [0.12, 0.12, -0.14],
            [-0.12, 0.12, -0.14],
            [0, 0.1, -0.2],
            [0.2, 0.0, -0.06],
            [-0.2, 0.0, -0.06],
          ].map(([x, y, z], i) => (
            <mesh key={i} position={[x as number, y as number, z as number]}>
              <icosahedronGeometry args={[0.12, 0]} />
              <Mat color={HAIR} />
            </mesh>
          ))}
        </group>
      );
    case "hijab":
      return (
        <group>
          {/* wrap around the head, open at the face */}
          <mesh position={[0, 0.02, -0.03]} scale={[1.12, 1.12, 1.1]}>
            <sphereGeometry args={[0.27, 12, 8, Math.PI * 0.72, Math.PI * 1.56]} />
            <Mat color={main} />
          </mesh>
          <mesh position={[0, 0.06, 0]} scale={[1.13, 1, 1.12]}>
            <sphereGeometry args={[0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
            <Mat color={main} />
          </mesh>
          {/* drape over the shoulders (kept clear of the coat to avoid z-fighting) */}
          <mesh position={[0, -0.24, 0]}>
            <cylinderGeometry args={[0.2, 0.3, 0.22, 12]} />
            <Mat color={main} />
          </mesh>
        </group>
      );
    case "bald":
    default:
      return null;
  }
}

function Accessory({ look }: { look: Look }) {
  switch (look.accessory) {
    case "glasses":
      return (
        <group position={[0, 0.02, 0.24]}>
          {[-0.09, 0.09].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <torusGeometry args={[0.055, 0.012, 6, 12]} />
              <Mat color="#1d1d24" />
            </mesh>
          ))}
          <mesh>
            <boxGeometry args={[0.06, 0.012, 0.012]} />
            <Mat color="#1d1d24" />
          </mesh>
        </group>
      );
    case "hairnet":
      return (
        <mesh position={[0, 0.08, -0.02]} scale={[1.18, 0.95, 1.18]}>
          <sphereGeometry args={[0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Mat color="#eef3f6" opacity={0.85} />
        </mesh>
      );
    case "headset":
      return <Headset look={look} />;
    case "hardhat":
      return (
        <group position={[0, 0.1, 0]}>
          <mesh scale={[1.15, 0.95, 1.2]}>
            <sphereGeometry args={[0.27, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Mat color="#f2c230" rough={0.5} />
          </mesh>
          <mesh position={[0, 0.005, 0.06]}>
            <cylinderGeometry args={[0.36, 0.36, 0.025, 14]} />
            <Mat color="#f2c230" rough={0.5} />
          </mesh>
        </group>
      );
    case "none":
    default:
      return null;
  }
}

export function Avatar({ look, motion, seated = false, seatHeight = 0.48 }: { look: Look; motion?: RefObject<Motion>; seated?: boolean; seatHeight?: number }) {
  const root = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const phase = useRef(Math.random() * 10);
  const skin = SKINS[look.skin];
  const c = outfitColors(look);
  // Distinct male geometry is shared by the creator, local/remote players and male guides.
  const male = look.gender === "male";
  const armX = male ? 0.34 : 0.29;
  const legX = male ? 0.115 : 0.1;
  const shortSleeves = male && (look.outfit === "casual" || look.outfit === "apron");
  const lowerLeg = seated ? Math.max(0.32, seatHeight / (male ? 1.04 : 1) - 0.06) : 0.36;

  useFrame((state, dt) => {
    const speed = seated ? 0 : motion?.current?.speed ?? 0;
    phase.current += Math.min(dt, 0.1) * (2 + speed * 9);
    const swing = Math.sin(phase.current) * 0.7 * speed;
    if (legL.current) legL.current.rotation.x = seated ? -Math.PI / 2 : swing;
    if (legR.current) legR.current.rotation.x = seated ? -Math.PI / 2 : -swing;
    if (armL.current) armL.current.rotation.x = seated ? -0.25 : -swing * 0.8;
    if (armR.current) armR.current.rotation.x = seated ? -0.25 : swing * 0.8;
    if (root.current) {
      const idle = Math.sin(state.clock.elapsedTime * 2 + phase.current * 0.1) * 0.012 * (1 - speed);
      root.current.position.y = seated ? seatHeight - 0.78 * (male ? 1.04 : 1) : Math.abs(Math.sin(phase.current)) * 0.05 * speed + idle;
    }
  });

  return (
    <group ref={root} scale={male ? [1, 1.04, 1] : 1}>
      {/* ~50 parts per guest: batched so a busy floor stays a few draw calls per avatar.
          Re-keyed whenever the parts themselves change. */}
      <StaticBatch key={`${JSON.stringify(look)}:${seated}:${seatHeight}`}>
      {/* shadow */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.36, 16]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {/* legs (pivot at hip) */}
      {[
        [legL, -legX],
        [legR, legX],
      ].map(([ref, x]) => (
        <group key={x as number} userData={LIVE} ref={ref as RefObject<THREE.Group>} position={[x as number, 0.78, 0]}>
          <mesh position={[0, -0.18, 0]}>
            <boxGeometry args={[male ? 0.18 : 0.15, 0.36, male ? 0.2 : 0.17]} />
            <Mat color={c.legs} />
          </mesh>
          <group position={[0, -0.36, 0]} rotation={[seated ? Math.PI / 2 : 0, 0, 0]}>
            <mesh position={[0, -lowerLeg / 2, 0]}>
              <boxGeometry args={[male ? 0.18 : 0.15, lowerLeg, male ? 0.2 : 0.17]} />
              <Mat color={c.legs} />
            </mesh>
            <mesh position={[0, -lowerLeg - 0.02, 0.04]}>
              <boxGeometry args={[male ? 0.19 : 0.16, 0.08, male ? 0.29 : 0.26]} />
              <Mat color="#1c1a1f" />
            </mesh>
          </group>
        </group>
      ))}
      {/* torso */}
      {male ? (
        <TaperedBody position={[0, 1.08, 0]} top={0.55} bottom={0.4} height={0.6} depth={0.29} color={c.shirt} />
      ) : (
        <mesh position={[0, 1.08, 0]}>
          <boxGeometry args={[0.44, 0.6, 0.26]} />
          <Mat color={c.shirt} />
        </mesh>
      )}
      {c.coat && (male ? (
        <group>
          <TaperedBody position={[0, 1.08 - c.coatLength / 2, -0.15]} top={0.58} bottom={0.56} height={0.62 + c.coatLength} depth={0.045} color={c.coat} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.27, 1.08 - c.coatLength / 2, 0]}>
                <boxGeometry args={[0.035, 0.62 + c.coatLength, 0.31]} />
                <Mat color={c.coat!} />
              </mesh>
              <mesh position={[side * 0.18, 1.08 - c.coatLength / 2, 0.15]}>
                <boxGeometry args={[0.2, 0.62 + c.coatLength, 0.035]} />
                <Mat color={c.coat!} />
              </mesh>
              <mesh position={[side * 0.105, 1.275, 0.18]} rotation={[0, 0, side * 0.38]}>
                <boxGeometry args={[0.075, 0.21, 0.025]} />
                <Mat color={c.coat!} />
              </mesh>
            </group>
          ))}
        </group>
      ) : (
        <group>
          {/* open coat: two front panels and a back; the back stays behind the
              shirt front (z 0.13) so the two faces never z-fight in the lapel gap */}
          {[-0.14, 0.14].map((x) => (
            <mesh key={x} position={[x, 1.08 - c.coatLength / 2, 0.125]}>
              <boxGeometry args={[0.17, 0.62 + c.coatLength, 0.07]} />
              <Mat color={c.coat} />
            </mesh>
          ))}
          <mesh position={[0, 1.08 - c.coatLength / 2, -0.03]}>
            <boxGeometry args={[0.48, 0.62 + c.coatLength, 0.24]} />
            <Mat color={c.coat} />
          </mesh>
        </group>
      ))}
      {male && (
        <group>
          <mesh position={[0, 0.79, 0.015]}>
            <boxGeometry args={[0.41, 0.055, 0.25]} />
            <Mat color={DARK} />
          </mesh>
          <mesh position={[0, 0.79, 0.15]}>
            <boxGeometry args={[0.06, 0.04, 0.018]} />
            <Mat color="#a5a7a0" metal={0.25} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.075, 1.335, 0.153]} rotation={[0, 0, side * 0.4]}>
              <boxGeometry args={[0.11, 0.08, 0.018]} />
              <Mat color={c.shirt} />
            </mesh>
          ))}
          {[1.19, 1.08, 0.97].map((y) => (
            <mesh key={y} position={[0, y, 0.155]}>
              <sphereGeometry args={[0.012, 6, 4]} />
              <Mat color={look.outfit === "blazer" ? DARK : WHITE} />
            </mesh>
          ))}
        </group>
      )}
      {look.outfit === "apron" && (
        <mesh position={[0, 0.92, 0.14]}>
          <boxGeometry args={[0.38, 0.72, 0.02]} />
          <Mat color={COLORS[look.color]} />
        </mesh>
      )}
      {look.outfit === "uniform" && (
        <mesh position={[0, 1.2, 0.135]}>
          <boxGeometry args={[0.12, 0.08, 0.01]} />
          <Mat color={WHITE} />
        </mesh>
      )}
      {/* MMI logo patch on the wearer's left chest */}
      {look.outfit === "casual" &&
        (male ? (
          <ChestBadge position={[0.12, 1.21, 0.139]} rotation={[0.066, 0, 0]} />
        ) : (
          <ChestBadge position={[0.1, 1.21, 0.132]} />
        ))}
      {look.outfit === "labcoat" &&
        (male ? <ChestBadge position={[0.18, 1.12, 0.17]} /> : <ChestBadge position={[0.14, 1.18, 0.162]} />)}
      {/* arms (pivot at shoulder) */}
      {[
        [armL, -armX],
        [armR, armX],
      ].map(([ref, x]) => (
        <group key={x as number} userData={LIVE} ref={ref as RefObject<THREE.Group>} position={[x as number, 1.34, 0]} rotation={[0, 0, male ? Math.sign(x as number) * 0.055 : 0]}>
          <mesh position={[0, shortSleeves ? -0.14 : -0.27, 0]}>
            <boxGeometry args={[male ? 0.15 : 0.12, shortSleeves ? 0.28 : 0.52, male ? 0.18 : 0.14]} />
            <Mat color={c.sleeve} />
          </mesh>
          {shortSleeves && (
            <mesh position={[0, -0.4, 0]}>
              <boxGeometry args={[0.13, 0.25, 0.15]} />
              <Mat color={skin} />
            </mesh>
          )}
          <mesh position={[0, -0.57, 0]}>
            <icosahedronGeometry args={[male ? 0.075 : 0.065, 0]} />
            <Mat color={skin} />
          </mesh>
        </group>
      ))}
      {/* neck + head */}
      <mesh position={[0, 1.42, 0]}>
        <cylinderGeometry args={[male ? 0.095 : 0.07, male ? 0.1 : 0.08, 0.1, 8]} />
        <Mat color={skin} />
      </mesh>
      <group position={[0, 1.66, 0]}>
        <mesh scale={male ? [0.98, 1, 0.94] : 1}>
          <icosahedronGeometry args={[0.25, 2]} />
          <Mat color={skin} />
        </mesh>
        {male && (
          <group>
            {/* rounded jaw: a flattened sphere blends into the head instead of a boxy slab */}
            <mesh position={[0, -0.09, 0.015]} scale={[0.92, 0.66, 0.88]}>
              <sphereGeometry args={[0.245, 14, 10]} />
              <Mat color={skin} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh position={[side * 0.245, -0.015, 0]} scale={[0.65, 1, 0.6]}>
                  <sphereGeometry args={[0.06, 8, 6]} />
                  <Mat color={skin} />
                </mesh>
                <mesh position={[side * 0.085, 0.09, 0.225]} rotation={[0, 0, side * 0.08]}>
                  <boxGeometry args={[0.095, 0.022, 0.02]} />
                  <Mat color={HAIR} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, -0.015, 0.245]}>
              <boxGeometry args={[0.045, 0.065, 0.055]} />
              <Mat color={skin} />
            </mesh>
          </group>
        )}
        {[-0.085, 0.085].map((x) => (
          <mesh key={x} position={[x, 0.02, 0.225]}>
            <sphereGeometry args={[male ? 0.024 : 0.028, 6, 4]} />
            <Mat color="#1d1418" />
          </mesh>
        ))}
        {male ? (
          <mesh position={[0, -0.105, 0.23]}>
            <boxGeometry args={[0.075, 0.012, 0.012]} />
            <Mat color="#704b3d" />
          </mesh>
        ) : (
          <mesh position={[0, -0.09, 0.225]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.045, 0.01, 4, 8, Math.PI]} />
            <Mat color="#8a3b47" />
          </mesh>
        )}
        <Hair look={look} />
        <Accessory look={look} />
      </group>
      </StaticBatch>
    </group>
  );
}
