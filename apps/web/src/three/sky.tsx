import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Where the evening sun stands, seen from the roof: low in the north-west. */
export const SUN: readonly [number, number, number] = [-0.55, 0.13, -0.82];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Sky dome: dusk gradient, sun with glow, drifting cloud layers and the first stars. */
export function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(...SUN).normalize() } },
        vertexShader: "varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `varying vec3 vPos;
          uniform float uTime;
          uniform vec3 uSun;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
          }
          float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vPos);
            float h = d.y;
            vec3 top = vec3(0.16,0.12,0.30);
            vec3 mid = vec3(0.86,0.45,0.48);
            vec3 low = vec3(1.0,0.74,0.52);
            vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.6, h)) : mix(low, mid, smoothstep(-0.05, 0.12, h));
            float s = max(dot(d, uSun), 0.0);
            c += vec3(1.0, 0.62, 0.3) * (pow(s, 8.0) * 0.22 + pow(s, 90.0) * 0.4);
            // Clouds live on a plane overhead, so they get smaller and denser toward the horizon.
            if (h > 0.015) {
              vec2 p = d.xz / (h + 0.12);
              float n = fbm(p * vec2(1.1, 2.3) + vec2(uTime * 0.012, uTime * 0.004));
              float cloud = smoothstep(0.46, 0.76, n) * smoothstep(0.015, 0.09, h);
              vec3 lit = mix(vec3(0.52, 0.3, 0.44), vec3(1.0, 0.76, 0.58), smoothstep(0.76, 0.46, n) * 0.6 + pow(s, 3.0) * 0.5);
              c = mix(c, lit, cloud * 0.72);
            }
            c = mix(c, vec3(1.0, 0.93, 0.78), smoothstep(0.99955, 0.99975, s));
            float star = step(0.9982, hash(floor(d.xz / (h + 0.4) * 190.0))) * smoothstep(0.32, 0.65, h);
            c += star * 0.55;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    material.uniforms["uTime"]!.value = clock.elapsedTime;
  });
  return (
    <mesh material={material} renderOrder={-2}>
      <sphereGeometry args={[260, 32, 24]} />
    </mesh>
  );
}

function facadeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const r = seeded(23);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const k = r();
      ctx.fillStyle = k > 0.62 ? ["#ffc987", "#ffdca8", "#ffb066"][Math.floor(r() * 3)]! : "#17101f";
      ctx.fillRect(x * 32 + 8, y * 32 + 7, 16, 17);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The blocks around the factory, with lit windows. One mesh per facade tone. */
export function Skyline() {
  const { groups, facade } = useMemo(() => {
    const r = seeded(7);
    const parts: THREE.BufferGeometry[][] = [[], []];
    for (let i = 0; i < 110; i++) {
      const a = r() * Math.PI * 2;
      const dist = 60 + r() * 95;
      // Our factory is the tallest building around: most towers stay below the parapet.
      const tall = r() > 0.85;
      const w = 4 + r() * 7, d = 4 + r() * 7, h = tall ? 20 + r() * 7 : 6 + r() * 12;
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      const nor = g.getAttribute("normal");
      const shift = Math.floor(r() * 8) / 8;
      for (let k = 0; k < uv.count; k++) {
        // Roofs sample a dark gap between windows; walls get a window every 1.6 m.
        if (Math.abs(nor.getY(k)) > 0.5) uv.setXY(k, 0.01, 0.01);
        else uv.setXY(k, (uv.getX(k) * Math.round((Math.abs(nor.getX(k)) > 0.5 ? d : w) / 1.6)) / 8 + shift, (uv.getY(k) * Math.round(h / 1.6)) / 8);
      }
      g.translate(Math.cos(a) * dist, h / 2, Math.sin(a) * dist);
      parts[i % 3 === 0 ? 0 : 1]!.push(g);
    }
    const merged = parts.map((list) => {
      const g = mergeGeometries(list);
      for (const p of list) p.dispose();
      return g;
    });
    return { groups: merged, facade: facadeTexture() };
  }, []);
  useEffect(
    () => () => {
      for (const g of groups) g.dispose();
      facade.dispose();
    },
    [groups, facade],
  );
  return (
    <group position={[0, -18, 0]}>
      {groups.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color={i === 0 ? "#4a3957" : "#3b2e4a"} roughness={0.95} emissive="#ffb070" emissiveMap={facade} emissiveIntensity={0.55} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[500, 400]} />
        <meshStandardMaterial color="#3b2f49" />
      </mesh>
    </group>
  );
}

interface Layer {
  color: string;
  radius: number;
  height: number;
  /** How far the layer slides against the guest's movement: near layers slide more. */
  slide: number;
  kind: "hills" | "city";
  seed: number;
}
const LAYERS: readonly Layer[] = [
  { color: "#a8627a", radius: 238, height: 52, slide: 0.25, kind: "hills", seed: 3 },
  { color: "#7c4b70", radius: 215, height: 40, slide: 1.1, kind: "city", seed: 11 },
  { color: "#553a5f", radius: 190, height: 31, slide: 2.4, kind: "city", seed: 19 },
];

function silhouette({ color, kind, seed }: Layer): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const r = seeded(seed);
  ctx.fillStyle = color;
  if (kind === "hills") {
    // Volcano ridge on the horizon.
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 2048; x += 8) {
      const cone = (at: number, w: number, h: number) => h * Math.max(0, 1 - Math.abs(x - at) / w) ** 1.5;
      ctx.lineTo(x, 225 - Math.max(cone(700, 460, 185), cone(1240, 380, 120), cone(1720, 420, 150), cone(180, 330, 105)) - Math.sin(x * 0.021) * 5 - Math.sin(x * 0.05) * 2.5);
    }
    ctx.lineTo(2048, 256);
    ctx.fill();
  } else {
    let x = 0;
    while (x < 2048) {
      const w = 22 + r() * 52, h = 70 + r() * r() * 175;
      ctx.fillStyle = color;
      ctx.fillRect(x, 256 - h, w, h);
      if (r() > 0.75) ctx.fillRect(x + w / 2 - 1.5, 256 - h - 16, 3, 16);
      ctx.fillStyle = "rgba(255,205,140,0.75)";
      for (let yy = 256 - h + 8; yy < 250; yy += 11) for (let xx = x + 5; xx < x + w - 6; xx += 9) if (r() > 0.72) ctx.fillRect(xx, yy, 3.5, 5);
      x += w + (r() > 0.7 ? r() * 14 : 0);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Parallax horizon: cut-out layers behind the city that slide at different speeds as you walk. */
export function ParallaxHorizon({ selfPos }: { selfPos: RefObject<{ x: number; z: number }> }) {
  const group = useRef<THREE.Group>(null);
  const textures = useMemo(() => LAYERS.map(silhouette), []);
  const eased = useRef<{ x: number; z: number } | null>(null);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  useFrame((_, dt) => {
    const me = selfPos.current;
    if (Math.abs(me.z) > 50) return; // not placed yet
    const e = (eased.current ??= { x: me.x, z: me.z });
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 5);
    e.x += (me.x - e.x) * k;
    e.z += (me.z - e.z) * k;
    group.current?.children.forEach((layer, i) => {
      layer.position.x = -e.x * LAYERS[i]!.slide;
      layer.position.z = -e.z * LAYERS[i]!.slide * 0.4;
    });
  });
  return (
    <group ref={group} userData={{ live: true }}>
      {LAYERS.map((l, i) => (
        <mesh key={i} position={[0, -18 + l.height / 2, 0]} renderOrder={-1}>
          {/* open half-cylinder around the north side, seen from inside */}
          <cylinderGeometry args={[l.radius, l.radius, l.height, 48, 1, true, Math.PI * 0.45, Math.PI * 1.1]} />
          <meshBasicMaterial map={textures[i]} alphaTest={0.5} side={THREE.BackSide} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
