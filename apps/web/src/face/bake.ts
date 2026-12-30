import { FACE_PATCH_SIZE, FACE_UNIT, type Face } from "@mmivf/shared";
import { flatten, sample, shapeOf, type Pixels, type RGB, type View } from "./warp";

/** A finished face whose picture is not packed as JPEG yet. */
export type Baked = Omit<Face, "image"> & { patch: Uint8ClampedArray<ArrayBuffer> };

/** Same points with y up, for comparing shapes. */
const upwards = (p: Float32Array) => p.map((v, i) => (i % 3 === 1 ? -v : v));

/** The iris colour: the ring between the pupil and the edge, without reflections of a window or a lamp. */
function irisColour(p: Pixels, points: Float32Array): RGB {
  const seen: RGB[] = [];
  for (const [centre, edge] of [[468, 469], [473, 474]] as const) {
    const cx = points[centre * 3]!, cy = points[centre * 3 + 1]!, r = Math.hypot(points[edge * 3]! - cx, points[edge * 3 + 1]! - cy);
    // Left and right of the pupil; the lids cover the top and the bottom.
    for (const side of [-1, 1])
      for (let a = -0.6; a <= 0.6; a += 0.15)
        for (const k of [0.55, 0.65, 0.75]) {
          const x = cx + side * Math.cos(a) * r * k, y = cy + Math.sin(a) * r * k;
          seen.push([sample(p, x, y, 0), sample(p, x, y, 1), sample(p, x, y, 2)]);
        }
  }
  seen.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const some = seen.slice(Math.floor(seen.length * 0.2), Math.ceil(seen.length * 0.6));
  return [0, 1, 2].map((k) => some.reduce((s, c) => s + c[k]!, 0) / some.length) as unknown as RGB;
}

/** Turns the pictures into the small flat face that is stored. The pictures are not kept. */
export function bakeFace(front: View, sides: readonly View[]): Baked {
  const { patch, skin } = flatten([front, ...sides], FACE_PATCH_SIZE);
  // Rooms differ a lot in brightness: bring very dark and very bright pictures into the range of real skin.
  const light = 0.3 * skin[0] + 0.59 * skin[1] + 0.11 * skin[2];
  const lift = Math.min(1.9, Math.max(0.75, Math.min(205, Math.max(light < 80 ? light * 0.55 + 48 : light, 62)) / light));
  for (let i = 0; i < patch.data.length; i += 4) for (let k = 0; k < 3; k++) patch.data[i + k] = patch.data[i + k]! * lift;
  const whole = (c: RGB, by = 1) => c.map((v) => Math.round(Math.min(255, Math.max(0, v * by)))) as [number, number, number];
  return {
    patch: patch.data as Uint8ClampedArray<ArrayBuffer>,
    shape: shapeOf(upwards(front.points), FACE_UNIT).map((v) => Math.min(4000, Math.max(-4000, v))),
    skin: whole(skin, lift),
    iris: whole(irisColour(front.picture, front.points), Math.min(1.2, lift)),
  };
}
