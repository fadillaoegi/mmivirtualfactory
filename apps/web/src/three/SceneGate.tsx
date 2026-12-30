import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { prepare } from "./ready";

/** Gets the floor it is mounted with ready, then reports. Mount it after the floor, with the floor's key. */
export function SceneGate({ onReady }: { onReady: () => void }) {
  const get = useThree((s) => s.get);
  const report = useRef(onReady);
  report.current = onReady;
  useEffect(() => {
    let gone = false;
    const { gl, scene, camera, clock, advance } = get();
    prepare({ gl, scene, camera, draw: () => advance(clock.elapsedTime + 1 / 60) }, () => gone)
      .catch((error: unknown) => console.warn("floor not prepared", error))
      .finally(() => !gone && report.current());
    return () => {
      gone = true;
    };
  }, [get]);
  return null;
}
