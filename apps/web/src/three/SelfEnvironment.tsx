import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";

/**
 * Lights and reflects the room with itself: once everything has loaded, the scene is photographed
 * in all directions from `at` and becomes the environment map. Metal, glass and skin then mirror
 * the real lamps, windows and plants instead of a generic studio.
 */
export function SelfEnvironment({ at, intensity }: { at: readonly [number, number, number]; intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [x, y, z] = at;
  useEffect(() => {
    let target: THREE.WebGLRenderTarget | null = null;
    const before = scene.environmentIntensity;
    scene.environmentIntensity = intensity;
    const capture = () => {
      const pmrem = new THREE.PMREMGenerator(gl);
      const autoUpdate = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      const next = pmrem.fromScene(scene, 0, 0.1, 100, { position: new THREE.Vector3(x, y, z) });
      gl.shadowMap.autoUpdate = autoUpdate;
      pmrem.dispose();
      scene.environment = next.texture;
      target?.dispose();
      target = next;
    };
    // The first picture may miss late textures; the second also adds light bounced off the first.
    const timers = [1200, 3500].map((ms) => window.setTimeout(capture, ms));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (target && scene.environment === target.texture) scene.environment = null;
      target?.dispose();
      scene.environmentIntensity = before;
    };
  }, [gl, scene, x, y, z, intensity]);
  return null;
}
