import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Sprite animation: camera-facing billboards that play a flipbook (frames side by side in one
 * texture). Each effect is a single draw call; the motion runs in the vertex shader.
 */
const GRID = 4;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Sheet = "steam" | "splash";
const sheets = new Map<Sheet, THREE.CanvasTexture>();

/** 16 frames: a puff that swells and frays, or a drop that lands and throws up a crown of water. */
function sheet(kind: Sheet): THREE.CanvasTexture {
  const cached = sheets.get(kind);
  if (cached) return cached;
  const f = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = f * GRID;
  const ctx = canvas.getContext("2d")!;
  for (let k = 0; k < GRID * GRID; k++) {
    const t = k / (GRID * GRID - 1);
    const cx = (k % GRID) * f + f / 2, cy = Math.floor(k / GRID) * f + f / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - f / 2, cy - f / 2, f, f);
    ctx.clip();
    if (kind === "steam") {
      const r = seeded(17);
      for (let i = 0; i < 14; i++) {
        const a = r() * Math.PI * 2 + t * (r() - 0.5) * 2.2;
        const d = f * (0.05 + 0.24 * t) * (0.3 + r());
        const size = f * (0.1 + r() * 0.1 + t * 0.07);
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        const g = ctx.createRadialGradient(x, y, 0, x, y, size);
        const alpha = 0.42 * (1 - t * 0.55) * (0.5 + r() * 0.5);
        g.addColorStop(0, `rgba(255,255,255,${alpha})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
      }
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      const r = seeded(29);
      if (k < 8) {
        // Falling drop, stretching as it speeds up.
        ctx.beginPath();
        ctx.ellipse(cx, cy, f * 0.1, f * (0.12 + t * 0.26), 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = (k - 8) / 7;
        ctx.globalAlpha = 1 - s * 0.85;
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = f * 0.02;
        ctx.beginPath();
        ctx.ellipse(cx, cy + f * 0.2, f * (0.08 + s * 0.36), f * (0.02 + s * 0.09), 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + r();
          const x = cx + Math.cos(a) * f * (0.06 + s * 0.3), y = cy + f * 0.2 - Math.sin(s * Math.PI) * f * (0.15 + r() * 0.22);
          ctx.beginPath();
          ctx.arc(x, y, f * 0.026 * (1 - s * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  sheets.set(kind, t);
  return t;
}

const FRAGMENT = `
  uniform sampler2D uSheet;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vLife;
  varying float vFade;
  void main() {
    // The flipbook: pick the frame from the particle's age, then look up this point inside it.
    float frame = min(floor(vLife * ${GRID * GRID}.0), ${GRID * GRID - 1}.0);
    vec2 cell = vec2(mod(frame, ${GRID}.0), floor(frame / ${GRID}.0));
    vec2 uv = (cell + gl_PointCoord) / ${GRID}.0;
    vec4 c = texture2D(uSheet, vec2(uv.x, 1.0 - uv.y));
    gl_FragColor = vec4(uColor * c.rgb, c.a * uOpacity * vFade);
    if (gl_FragColor.a < 0.004) discard;
    #include <colorspace_fragment>
  }`;

const HEAD = `
  attribute vec4 seed;
  uniform float uTime;
  uniform float uScale;
  varying float vLife;
  varying float vFade;`;

const STEAM_VERTEX = `${HEAD}
  void main() {
    vLife = fract(uTime * (0.16 + seed.w * 0.07) + seed.x);
    vec3 p = position;
    float sway = sin(uTime * 0.7 + seed.y * 6.28) * 0.12;
    p += vec3((seed.y - 0.5) * 0.5 + sway * vLife, vLife * 1.5, (seed.z - 0.5) * 0.3) * vec3(1.0 + vLife, 1.0, 1.0);
    vFade = smoothstep(0.0, 0.15, vLife) * smoothstep(1.0, 0.55, vLife);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uScale * (0.7 + vLife * 1.1) / -mv.z;
  }`;

const SPLASH_VERTEX = `${HEAD}
  uniform float uDrop;
  uniform float uReach;
  void main() {
    vLife = fract(uTime * (0.95 + seed.w * 0.3) + seed.x);
    float angle = seed.y * 6.2831;
    float reach = uReach * (0.55 + seed.z * 0.45);
    // First half: a ballistic arc from the spout. Second half: the splash where it landed.
    float t = min(vLife * 2.0, 1.0);
    float y = 1.15 * t - (1.15 + uDrop) * t * t;
    vec3 p = position + vec3(cos(angle) * reach * t, y, sin(angle) * reach * t);
    vFade = 1.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uScale * (vLife < 0.5 ? 0.16 : 0.42) / -mv.z;
  }`;

function useSprites(kind: Sheet, origins: readonly (readonly [number, number, number])[], per: number, vertexShader: string, uniforms: Record<string, unknown>, color: string, opacity: number) {
  const { geometry, material } = useMemo(() => {
    const r = seeded(kind === "steam" ? 41 : 43);
    const n = origins.length * per;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos.set(origins[Math.floor(i / per)]!, i * 3);
      seed.set([(i % per) / per + r() * 0.05, r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 2.5;
    const m = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSheet: { value: sheet(kind) },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
        uScale: { value: 1 },
        ...Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
      },
    });
    return { geometry: g, material: m };
    // Origins and settings are constants of the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ clock, gl, camera }) => {
    material.uniforms["uTime"]!.value = clock.elapsedTime;
    // Point sizes are in device pixels: convert metres using the projection.
    material.uniforms["uScale"]!.value = gl.domElement.height * 0.5 * camera.projectionMatrix.elements[5]!;
  });
  return { geometry, material };
}

/** Warm vapour rising from open mixing tanks. */
export function Steam({ origins }: { origins: readonly (readonly [number, number, number])[] }) {
  return <points {...useSprites("steam", origins, 9, STEAM_VERTEX, {}, "#ffffff", 1)} />;
}

/** Drops thrown from a fountain spout that splash `drop` metres below it. */
export function Splash({ origin, drop, reach }: { origin: readonly [number, number, number]; drop: number; reach: number }) {
  return <points {...useSprites("splash", [origin], 70, SPLASH_VERTEX, { uDrop: drop, uReach: reach }, "#e4f8ff", 0.9)} />;
}
