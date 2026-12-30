import { z } from "zod";

/**
 * A scanned face, made on the guest's own device: a flattened colour picture (JPEG) laid out like the
 * characters' head textures, the shape of the face as points, and two measured colours. The camera
 * pictures themselves never leave the device.
 */
export const FACE_PATCH_SIZE = 512;
export const FACE_POINTS = 478;
/** Shape coordinates are whole numbers: thousandths of the distance between the outer eye corners. */
export const FACE_UNIT = 1000;
export const FACE_IMAGE_MAX_BYTES = 150_000;
/** Room for the picture as base64 plus the points. */
export const FACE_BODY_MAX_BYTES = 240_000;

const colour = z.tuple([z.int().min(0).max(255), z.int().min(0).max(255), z.int().min(0).max(255)]);
export const faceSchema = z.strictObject({
  image: z.base64().max(Math.ceil((FACE_IMAGE_MAX_BYTES * 4) / 3) + 4),
  shape: z.array(z.int().min(-4000).max(4000)).length(FACE_POINTS * 3),
  skin: colour,
  iris: colour,
});
export type Face = z.infer<typeof faceSchema>;

/** Whether guests scan their face at check-in. "required" still lets in a device without a usable camera. */
export const FACE_SCAN_MODES = ["required", "optional", "off"] as const;
export type FaceScanMode = (typeof FACE_SCAN_MODES)[number];

/** Width and height of a baseline or progressive JPEG, or null when it is not one. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xc2) return { height: b[i + 5]! * 256 + b[i + 6]!, width: b[i + 7]! * 256 + b[i + 8]! };
    if (marker === 0xda) return null;
    i += 2 + b[i + 2]! * 256 + b[i + 3]!;
  }
  return null;
}
