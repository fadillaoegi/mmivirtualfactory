import { FACE_PATCH_SIZE, type Face } from "@mmivf/shared";
import type { Pixels } from "./warp";

/** A face ready to be painted onto a character. */
export interface ReadyFace {
  patch: Pixels;
  shape: readonly number[];
  skin: Face["skin"];
  iris: Face["iris"];
}

const faces = new Map<string, Promise<ReadyFace | null>>();
const KEPT = 60;

async function decode(face: Face): Promise<ReadyFace> {
  const bytes = Uint8Array.from(atob(face.image), (c) => c.charCodeAt(0));
  const picture = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_PATCH_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(picture, 0, 0, FACE_PATCH_SIZE, FACE_PATCH_SIZE);
  picture.close();
  return { patch: ctx.getImageData(0, 0, FACE_PATCH_SIZE, FACE_PATCH_SIZE), shape: face.shape, skin: face.skin, iris: face.iris };
}

/** The face with this id, or null when it is gone or can't be fetched: the character then keeps its own. */
export function getFace(id: string): Promise<ReadyFace | null> {
  let face = faces.get(id);
  if (!face) {
    face = fetch(`/api/faces/${id}`, { credentials: "same-origin" })
      .then(async (res) => (res.ok ? decode((await res.json()) as Face) : null))
      .catch(() => null);
    // Try again next time rather than remembering a dropped connection.
    void face.then((f) => f === null && faces.delete(id));
    faces.set(id, face);
    const oldest = faces.keys().next().value;
    if (faces.size > KEPT && oldest) faces.delete(oldest);
  }
  return face;
}

/** Makes a fresh scan available under a made-up id, to try it on before it is sent. */
export function tryFace(face: Face): string {
  const id = `local-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
  faces.set(id, decode(face));
  return id;
}
export const forgetFace = (id: string) => void faces.delete(id);
