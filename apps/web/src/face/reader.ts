import { FACE_PATCH_SIZE, type Face } from "@mmivf/shared";
import type { Baked } from "./bake";
import type { Reading } from "./reading";
import type { View } from "./warp";
import type { Answer, Ask } from "./worker";
import FaceWorker from "./worker?worker";

export interface FaceReader {
  read(picture: HTMLCanvasElement): Promise<Reading>;
  make(front: View, sides: View[]): Promise<Face>;
  close(): void;
}

function pack({ patch, ...rest }: Baked): Face {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_PATCH_SIZE;
  canvas.getContext("2d")!.putImageData(new ImageData(patch, FACE_PATCH_SIZE), 0, 0);
  return { ...rest, image: canvas.toDataURL("image/jpeg", 0.88).split(",")[1]! };
}

async function besideThePage(): Promise<FaceReader> {
  const worker = new FaceWorker();
  const open = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>();
  let last = 0;
  const fail = (error: Error) => {
    for (const { reject } of open.values()) reject(error);
    open.clear();
  };
  worker.onerror = (e) => fail(new Error(e.message || "face worker"));
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    const waiting = open.get(data.id);
    open.delete(data.id);
    if (data.error) waiting?.reject(new Error(data.error));
    else waiting?.resolve(data.result);
  };
  type Body = Ask extends infer A ? (A extends Ask ? Omit<A, "id"> : never) : never;
  const ask = <T>(body: Body, transfer: Transferable[] = []) =>
    new Promise<T>((resolve, reject) => {
      open.set(++last, { resolve: resolve as (result: unknown) => void, reject });
      worker.postMessage({ ...body, id: last }, transfer);
    });
  const close = () => {
    worker.terminate();
    fail(new Error("closed"));
  };
  try {
    await ask({ load: true });
  } catch (error) {
    close();
    throw error;
  }
  return {
    read: async (picture) => {
      const bitmap = await createImageBitmap(picture);
      return ask<Reading>({ read: bitmap }, [bitmap]);
    },
    make: async (front, sides) => pack(await ask<Baked>({ bake: [front, ...sides] })),
    close,
  };
}

/** For browsers whose workers cannot draw (Safari before 17): the same work, with a less smooth picture. */
async function inThePage(): Promise<FaceReader> {
  const [{ faceDetector }, { toReading }, { bakeFace }] = await Promise.all([import("./detector"), import("./reading"), import("./bake")]);
  const detector = await faceDetector();
  return {
    read: async (picture) => toReading(detector.detect(picture), picture.width, picture.height),
    make: async (front, sides) => pack(bakeFace(front, sides)),
    close: () => {},
  };
}

/** Loads the detector; the camera is not needed for that. */
export async function openReader(): Promise<FaceReader> {
  if (typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined")
    try {
      return await besideThePage();
    } catch (error) {
      console.warn("face scan runs in the page", error);
    }
  return inThePage();
}
