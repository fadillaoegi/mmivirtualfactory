import type { FaceLandmarkerResult } from "@mediapipe/tasks-vision";

/** What the detector saw in one camera picture. */
export interface Reading {
  faces: number;
  /** 478 points in pixels: x right, y down, z towards the camera. Empty without a face. */
  points: Float32Array;
  /** Degrees; positive is towards the guest's own left. */
  yaw: number;
  /** Degrees; positive is down. */
  pitch: number;
  /** 0 to 1. */
  blink: number;
  mouth: number;
}

const DEG = 180 / Math.PI;

export function toReading(result: FaceLandmarkerResult, width: number, height: number): Reading {
  const face = result.faceLandmarks[0], m = result.facialTransformationMatrixes[0]?.data;
  if (!face || !m) return { faces: 0, points: new Float32Array(0), yaw: 0, pitch: 0, blink: 0, mouth: 0 };
  const points = new Float32Array(face.length * 3);
  // The detector's depth runs away from the camera; the models have z forward.
  face.forEach((p, i) => points.set([p.x * width, p.y * height, -p.z * width], i * 3));
  const shapes = result.faceBlendshapes[0]?.categories ?? [];
  const much = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
  return {
    faces: result.faceLandmarks.length,
    points,
    yaw: Math.atan2(m[8]!, m[10]!) * DEG,
    pitch: Math.atan2(-m[9]!, Math.hypot(m[8]!, m[10]!)) * DEG,
    blink: Math.max(much("eyeBlinkLeft"), much("eyeBlinkRight")),
    mouth: much("jawOpen"),
  };
}
