import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Adaptive rendering quality. Every device gets the full scene; what adapts is how many pixels
 * are shaded and whether the costliest effect (the lobby's real-time floor reflection) runs.
 *
 * The ladder, from best to lightest: full pixel ratio → steps down to 1× → reflections off →
 * below 1× (down to 0.6×). The controller walks down while frames are slow and back up while
 * they are fast; a level found too slow is not retried on the same floor, so it settles instead
 * of flickering between two levels.
 */
export type Tier = "high" | "low";

export type Level = { dpr: number; tier: Tier };

/** Phones and tablets: their high-DPI screens are the main frame-rate cost. */
const COARSE = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

function ladder(): Level[] {
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const max = Math.min(device, COARSE ? 1.5 : 1.75);
  const levels: Level[] = [];
  for (let d = max; d > 1.001; d = Math.round((d - 0.25) * 100) / 100) levels.push({ dpr: d, tier: "high" });
  levels.push({ dpr: Math.min(1, max), tier: "high" }, { dpr: Math.min(1, max), tier: "low" });
  for (const d of [0.85, 0.72, 0.6]) if (d < max) levels.push({ dpr: d, tier: "low" });
  return levels;
}

const LEVELS = ladder();
/** `?quality=<level>` pins a level (0 = best) for QA and screenshots; the controller then idles. */
const PINNED = (() => {
  if (typeof location === "undefined") return null;
  const raw = new URLSearchParams(location.search).get("quality");
  const n = raw === null ? Number.NaN : Number(raw);
  return Number.isInteger(n) ? Math.min(Math.max(n, 0), LEVELS.length - 1) : null;
})();
/** Phones start a step down: most can't shade their native resolution at 60 fps. */
let index = PINNED ?? (COARSE ? Math.max(0, LEVELS.findIndex((l) => l.dpr <= 1.25)) : 0);
const listeners = new Set<() => void>();
function setIndex(next: number) {
  if (next === index) return;
  index = next;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Current quality level. The Canvas takes its `dpr` from here (R3F re-applies the prop on render). */
export function useQuality(): Level {
  return LEVELS[useSyncExternalStore(subscribe, () => index)]!;
}

const WINDOW_S = 1;
/** Ignore the first seconds after a (re)mount: shader compiles and texture uploads stall frames. */
const WARMUP_S = 2.5;
const SLOW_FPS = 48;
const FAST_FPS = 57;

/** Mounted inside the Canvas; walks the quality ladder from measured frame rate. */
export function AdaptiveQuality({ scene }: { scene: string | number }) {
  const state = useRef({ frames: 0, time: 0, warm: 0, fastRuns: 0, blocked: new Set<number>(), lastFps: 0, noGain: 0, locked: false });

  useEffect(() => {
    const s = state.current;
    // A tab coming back to the foreground replays a huge first frame; restart the warm-up.
    const onVisible = () => {
      s.warm = 0;
      s.frames = 0;
      s.time = 0;
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // A new floor has a different cost: forget which levels were too slow and warm up again.
  useEffect(() => {
    const s = state.current;
    s.blocked.clear();
    s.noGain = 0;
    s.locked = false;
    s.lastFps = 0;
    s.warm = 0;
    s.frames = 0;
    s.time = 0;
    s.fastRuns = 0;
  }, [scene]);

  useFrame((_, dt) => {
    const s = state.current;
    if (PINNED !== null || dt > 0.5) return; // paused tab or debugger
    if (s.warm < WARMUP_S) {
      s.warm += dt;
      return;
    }
    s.frames += 1;
    s.time += dt;
    if (s.time < WINDOW_S) return;
    const fps = s.frames / s.time;
    s.frames = 0;
    s.time = 0;

    let next = index;
    if (fps < SLOW_FPS && s.lastFps > 0) {
      // Fewer pixels didn't help: the browser caps the frame rate (battery saver, 30 Hz panel) or
      // the CPU is the limit. Undo those useless steps and stop lowering quality on this floor.
      s.noGain = fps < s.lastFps * 1.12 ? s.noGain + 1 : 0;
      if (s.noGain >= 2) {
        s.locked = true;
        s.lastFps = 0;
        setIndex(Math.max(0, index - 2));
        s.warm = WARMUP_S - 0.6;
        return;
      }
    }
    if (fps >= SLOW_FPS) s.noGain = 0;
    s.lastFps = 0;
    if (s.locked) return;
    if (fps < SLOW_FPS && index < LEVELS.length - 1) {
      s.lastFps = fps;
      // Never climb back to a level that was too slow here: that is what makes quality flicker.
      s.blocked.add(index);
      next = index + 1;
      s.fastRuns = 0;
    } else if (fps >= FAST_FPS && index > 0 && !s.blocked.has(index - 1)) {
      // Climbing back is cautious: several fast seconds in a row.
      s.fastRuns += 1;
      if (s.fastRuns >= 4) {
        next = index - 1;
        s.fastRuns = 0;
      }
    } else {
      s.fastRuns = 0;
    }
    if (next === index) return;
    setIndex(next);
    // Changing resolution or effects costs a frame or two; don't judge those.
    s.warm = WARMUP_S - 0.6;
  });
  return null;
}
