/// <reference lib="webworker" />
// Reads the camera pictures next to the page, so the animation never waits for the detector.
import { faceDetector } from "./detector";
import { bakeFace } from "./bake";
import { toReading } from "./reading";
import type { View } from "./warp";

export type Ask = { id: number } & ({ load: true } | { read: ImageBitmap } | { bake: View[] });
export type Answer = { id: number; result?: unknown; error?: string };

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    if ("bake" in data) {
      const result = bakeFace(data.bake[0]!, data.bake.slice(1));
      return self.postMessage({ id: data.id, result } satisfies Answer);
    }
    const detector = await faceDetector();
    if ("load" in data) return self.postMessage({ id: data.id } satisfies Answer);
    const { width, height } = data.read;
    const result = toReading(detector.detect(data.read), width, height);
    data.read.close();
    self.postMessage({ id: data.id, result } satisfies Answer, [result.points.buffer]);
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) } satisfies Answer);
  }
};
