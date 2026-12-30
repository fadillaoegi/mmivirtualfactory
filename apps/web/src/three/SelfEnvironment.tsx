import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFinish } from "./ready";

/** An empty reflection. Shaders with and without one differ, so rooms start with this instead of nothing. */
const blanks = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
function blank(gl: THREE.WebGLRenderer): THREE.Texture {
  let texture = blanks.get(gl);
  if (!texture) {
    const pmrem = new THREE.PMREMGenerator(gl);
    texture = pmrem.fromScene(new THREE.Scene()).texture;
    pmrem.dispose();
    blanks.set(gl, texture);
  }
  return texture;
}

/**
 * Lights and reflects the room with itself: once everything has loaded, the scene is photographed
 * in all directions from `at` and becomes the environment map. Metal, glass and skin then mirror
 * the real lamps, windows and plants instead of a generic studio.
 */
export function SelfEnvironment({ at, intensity }: { at: readonly [number, number, number]; intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [x, y, z] = at;
  const target = useRef<THREE.WebGLRenderTarget | null>(null);
  useEffect(() => {
    const before = scene.environmentIntensity;
    scene.environmentIntensity = intensity;
    scene.environment ??= blank(gl);
    return () => {
      if (scene.environment === target.current?.texture || scene.environment === blanks.get(gl)) scene.environment = null;
      target.current?.dispose();
      target.current = null;
      scene.environmentIntensity = before;
    };
  }, [gl, scene, intensity]);
  // Runs twice: the second picture also has the light bounced off the first.
  useFinish(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const autoUpdate = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    const next = pmrem.fromScene(scene, 0, 0.1, 100, { position: new THREE.Vector3(x, y, z) });
    gl.shadowMap.autoUpdate = autoUpdate;
    pmrem.dispose();
    scene.environment = next.texture;
    target.current?.dispose();
    target.current = next;
  });
  return null;
}
