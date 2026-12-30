import type { FaceLandmarker } from "@mediapipe/tasks-vision";

const inWorker = typeof document === "undefined";
// A worker of the dev server is a module, which needs the library's other build; the bundled worker is a classic script.
const build = inWorker && import.meta.env.DEV ? "vision-module" : "vision";

let loading: Promise<FaceLandmarker> | null = null;

/** Finds 478 points on a face, on this device. About 7 MB, fetched when first needed. */
export function faceDetector(): Promise<FaceLandmarker> {
  loading ??= (async () => {
    const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
    return FaceLandmarker.createFromOptions(
      { wasmLoaderPath: `/face/${build}.js`, wasmBinaryPath: `/face/${build}.wasm` },
      { baseOptions: { modelAssetPath: "/face/face_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numFaces: 2, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true },
    );
  })();
  // A failed download may be tried again.
  loading.catch(() => (loading = null));
  return loading;
}
