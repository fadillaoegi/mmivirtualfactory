import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useQuality } from "./quality";

/** Phones get a quarter of the shadow texels; the area covered is the same. */
const COARSE = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const MAP = COARSE ? 1024 : 2048;
/** Half the side of the square around the guest that has real-time shadows, in metres. */
const REACH = 15;
const DISTANCE = 32;

const right = new THREE.Vector3();
const up = new THREE.Vector3();
const focus = new THREE.Vector3();

/**
 * A floor's main directional light, with shadow mapping that follows the guest. The shadow camera
 * moves in whole texels, otherwise every shadow edge shimmers while walking.
 *
 * The light tier keeps the light but stops drawing the shadow map and fades it out with a uniform:
 * switching `castShadow` off would recompile every shader on the floor and stall the frame.
 */
export function KeyLight({ from, intensity, color, selfPos, softness = 2.2 }: {
  /** Direction the light comes from. */
  from: readonly [number, number, number];
  intensity: number;
  color: string;
  selfPos: RefObject<{ x: number; z: number }>;
  softness?: number;
}) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const gl = useThree((s) => s.gl);
  const { tier } = useQuality();
  const dir = useMemo(() => new THREE.Vector3(...from).normalize(), [from[0], from[1], from[2]]);

  useEffect(() => {
    const on = tier === "high";
    gl.shadowMap.autoUpdate = on;
    if (light.current) light.current.shadow.intensity = on ? 1 : 0;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl, tier]);

  useFrame(() => {
    const l = light.current;
    if (!l) return;
    // The camera looks north from the south, so most of what is seen lies beyond the guest.
    focus.set(selfPos.current.x, 0, selfPos.current.z - 5);
    const texel = (REACH * 2) / MAP;
    right.set(0, 1, 0).cross(dir).normalize();
    up.copy(dir).cross(right);
    const r = focus.dot(right), u = focus.dot(up);
    focus.addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texel) * texel - u);
    target.position.copy(focus);
    l.position.copy(focus).addScaledVector(dir, DISTANCE);
    target.updateMatrixWorld();
  });

  return (
    <>
      <primitive object={target} />
      <directionalLight ref={light} target={target} intensity={intensity} color={color} castShadow shadow-mapSize={[MAP, MAP]} shadow-radius={softness} shadow-bias={-0.0006} shadow-normalBias={0.025}>
        <orthographicCamera attach="shadow-camera" args={[-REACH, REACH, REACH, -REACH, 1, DISTANCE * 2]} />
      </directionalLight>
    </>
  );
}
