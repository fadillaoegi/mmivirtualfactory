import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { getLogoTexture } from "./Avatar";

/**
 * Camera projection (projective texturing): a virtual projector is a camera, and every floor point
 * under it looks up the logo at the place where that camera sees it. Moving the projector moves
 * and stretches the image exactly like a real gobo light in a lobby.
 */
export function LogoProjection({ from, at, fov = 24, size = [7, 7], y = 0.012 }: { from: readonly [number, number, number]; at: readonly [number, number, number]; fov?: number; size?: readonly [number, number]; y?: number }) {
  const material = useMemo(() => {
    const projector = new THREE.PerspectiveCamera(fov, 1, 0.5, 30);
    projector.position.set(...from);
    projector.up.set(0, 0, -1);
    projector.lookAt(...at);
    projector.updateMatrixWorld();
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uLogo: { value: getLogoTexture() },
        uProjector: { value: new THREE.Matrix4().multiplyMatrices(projector.projectionMatrix, projector.matrixWorldInverse) },
      },
      vertexShader: `
        uniform mat4 uProjector;
        varying vec4 vProjected;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vProjected = uProjector * world;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform sampler2D uLogo;
        varying vec4 vProjected;
        void main() {
          if (vProjected.w <= 0.0) discard;
          vec2 p = vProjected.xy / vProjected.w;
          float r = length(p);
          if (r > 1.0) discard;
          vec4 logo = texture2D(uLogo, clamp(p / 0.76 * 0.5 + 0.5, 0.0, 1.0));
          float inside = smoothstep(0.76, 0.73, r);
          // A lens throws a slightly brighter centre and a thin halo around the picture.
          float ring = smoothstep(0.8, 0.83, r) * smoothstep(0.89, 0.86, r);
          vec3 light = logo.rgb * logo.a * inside * (0.95 - 0.3 * r) + vec3(0.62, 0.72, 0.45) * ring * 0.5;
          light += vec3(0.9, 0.95, 0.8) * 0.035 * smoothstep(1.0, 0.6, r);
          gl_FragColor = vec4(light, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }, [from[0], from[1], from[2], at[0], at[1], at[2], fov]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh position={[at[0], y, at[2]]} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={1}>
      <planeGeometry args={[size[0], size[1]]} />
    </mesh>
  );
}

let studio: { back: THREE.CanvasTexture; front: THREE.CanvasTexture } | null = null;

function canvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Back wall of the photo studio, and a cut-out layer with the camera, softbox and product table. */
function studioTextures() {
  studio ??= {
    back: canvas(512, 256, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#f3eee4");
      g.addColorStop(1, "#d9d2c6");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      // paper backdrop roll
      ctx.fillStyle = "#c9b8dd";
      ctx.fillRect(176, 18, 160, 238);
      ctx.fillStyle = "#8d78ab";
      ctx.fillRect(166, 12, 180, 9);
      // shelves of samples
      for (const x0 of [22, 372]) {
        for (let row = 0; row < 3; row++) {
          const y = 84 + row * 56;
          ctx.fillStyle = "#8a6f55";
          ctx.fillRect(x0, y, 118, 6);
          for (let i = 0; i < 6; i++) {
            const h = 18 + ((i * 7 + row * 5) % 4) * 6;
            ctx.fillStyle = ["#435c10", "#e8a7b4", "#f4ead8", "#7b5ea7", "#fbbc34", "#8fae8b"][(i + row * 2) % 6]!;
            ctx.fillRect(x0 + 8 + i * 18, y - h, 11, h);
            ctx.fillStyle = "#b98a2e";
            ctx.fillRect(x0 + 10 + i * 18, y - h - 5, 7, 5);
          }
        }
      }
    }),
    front: canvas(512, 256, (ctx) => {
      ctx.lineCap = "round";
      // product table
      ctx.fillStyle = "#f7f4ee";
      ctx.fillRect(196, 176, 120, 10);
      ctx.fillStyle = "#6b5a49";
      ctx.fillRect(204, 186, 7, 70);
      ctx.fillRect(301, 186, 7, 70);
      ctx.fillStyle = "#435c10";
      ctx.fillRect(238, 134, 20, 42);
      ctx.fillStyle = "#e8a7b4";
      ctx.fillRect(266, 148, 24, 28);
      ctx.fillStyle = "#b98a2e";
      ctx.fillRect(243, 124, 10, 10);
      // camera on a tripod
      ctx.strokeStyle = "#25272c";
      ctx.lineWidth = 6;
      for (const dx of [-30, 0, 30]) {
        ctx.beginPath();
        ctx.moveTo(110, 128);
        ctx.lineTo(110 + dx, 256);
        ctx.stroke();
      }
      ctx.fillStyle = "#1c1e22";
      ctx.fillRect(82, 92, 58, 38);
      ctx.fillRect(140, 102, 22, 20);
      // softbox on a stand
      ctx.beginPath();
      ctx.moveTo(408, 110);
      ctx.lineTo(408, 256);
      ctx.stroke();
      ctx.fillStyle = "#2a2c31";
      ctx.fillRect(364, 32, 88, 84);
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(371, 39, 74, 70);
    }),
  };
  return studio;
}

/**
 * Parallax (interior) mapping: a flat pane that ray-casts into a room behind it, so the back wall,
 * the floor and the equipment in between shift against each other as the guest walks past. The
 * room is long and shallow because the follow camera looks along the corridor, not into the pane.
 */
export function ParallaxWindow({ width, height, depth = 0.55 }: { width: number; height: number; depth?: number }) {
  const material = useMemo(() => {
    const t = studioTextures();
    return new THREE.ShaderMaterial({
      uniforms: { uBack: { value: t.back }, uFront: { value: t.front }, uRoom: { value: new THREE.Vector3(9, height * 0.95, depth) }, uTile: { value: new THREE.Vector2(width * 1.05, height * 1.9) } },
      vertexShader: `
        varying vec3 vPoint;
        varying vec3 vEye;
        void main() {
          vPoint = position;
          vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uBack;
        uniform sampler2D uFront;
        uniform vec3 uRoom; // half width, half height, depth
        uniform vec2 uTile; // metres covered by one studio set-up; the long room repeats it
        varying vec3 vPoint;
        varying vec3 vEye;
        void main() {
          vec3 ray = normalize(vPoint - vEye);
          // Distance to the side walls, floor/ceiling and back wall; the nearest one is what we see.
          vec3 wall = vec3(sign(ray.x) * uRoom.x, sign(ray.y) * uRoom.y, -uRoom.z);
          vec3 safe = vec3(abs(ray.x) < 1e-4 ? 1e-4 : ray.x, abs(ray.y) < 1e-4 ? 1e-4 : ray.y, min(ray.z, -1e-4));
          vec3 t = (wall - vec3(vPoint.xy, 0.0)) / safe;
          float hit = min(t.x, min(t.y, t.z));
          vec3 p = vPoint + ray * hit;
          vec3 c;
          if (hit == t.z) c = texture2D(uBack, p.xy / uTile + 0.5).rgb;
          else if (hit == t.y) c = ray.y < 0.0 ? vec3(0.36, 0.31, 0.27) : vec3(0.92, 0.9, 0.85);
          else c = vec3(0.62, 0.59, 0.55);
          c *= mix(0.62, 1.0, smoothstep(0.0, uRoom.z, -p.z));
          vec3 q = vPoint + ray * (-uRoom.z * 0.5 / min(ray.z, -1e-4));
          if (abs(q.x) < uRoom.x && abs(q.y) < uRoom.y) {
            vec4 f = texture2D(uFront, q.xy / uTile + vec2(0.62, 0.5));
            c = mix(c, f.rgb, smoothstep(0.35, 0.65, f.a));
          }
          // Glass: a faint sheen at grazing angles.
          c = mix(c, vec3(0.9, 0.93, 0.96), 0.22 * pow(1.0 - abs(ray.z), 3.0));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }, [width, height, depth]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material}>
      <planeGeometry args={[width, height]} />
    </mesh>
  );
}
