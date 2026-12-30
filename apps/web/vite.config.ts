import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * pdf.js needs its standard font files (Helvetica, Times…) to draw text in meeting slides. They are
 * copied from the pdfjs-dist package into /pdfjs/standard_fonts/ (Foxit fonts: BSD-3-Clause;
 * Liberation: OFL-1.1). Same approach as Ghostel.
 */
function pdfStandardFonts(): Plugin {
  const require = createRequire(import.meta.url);
  const dir = join(dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts");
  const prefix = "/pdfjs/standard_fonts/";
  return {
    name: "pdf-standard-fonts",
    configureServer(dev) {
      dev.middlewares.use((req, res, next) => {
        const name = req.url?.startsWith(prefix) ? req.url.slice(prefix.length) : null;
        if (!name || !/^[A-Za-z0-9_.-]+$/.test(name) || !readdirSync(dir).includes(name)) return next();
        res.setHeader("Content-Type", "application/octet-stream");
        res.end(readFileSync(join(dir, name)));
      });
    },
    generateBundle() {
      for (const name of readdirSync(dir)) {
        this.emitFile({ type: "asset", fileName: `pdfjs/standard_fonts/${name}`, source: readFileSync(join(dir, name)) });
      }
    },
  };
}

const visionDir = join(import.meta.dirname, "node_modules/@mediapipe/tasks-vision");

/** The face library reports usage figures to Google; this takes that out. Page and worker are bundled apart, and both need it. */
function faceLibraryQuiet(): Plugin {
  return {
    name: "face-library-quiet",
    transform(code, id) {
      // drei brings an older copy for a component this app does not use; it is dropped from the bundle.
      if (!id.split("?")[0]!.startsWith(join(realpathSync(visionDir), "vision_bundle"))) return;
      const send = "async send(t,e,r){";
      if (code.split(send).length !== 2 || code.split("https://odml.pa.googleapis.com").length !== 2) this.error("@mediapipe/tasks-vision changed: check how it sends usage figures (vite.config.ts, faceLibraryQuiet)");
      return { code: code.replace(send, `${send}return e?.("");`).replace("https://odml.pa.googleapis.com/v1/log", "about:blank"), map: null };
    },
  };
}

/**
 * The face scan runs on the guest's device with MediaPipe (Apache-2.0), served from here under /face/.
 * The library also reports usage figures to Google. No picture is in them, but nothing about a face
 * scan should leave the site, so sending is cut out; the build stops if a new version hides it elsewhere.
 */
function faceLibrary(): Plugin {
  const dir = visionDir;
  const files: Record<string, string> = { "vision.js": "text/javascript", "vision.wasm": "application/wasm" };
  // Workers of the dev server are modules and need the library's module build (face/detector.ts).
  const devFiles: Record<string, string> = { ...files, "vision-module.js": "text/javascript", "vision-module.wasm": "application/wasm" };
  const read = (name: string) => readFileSync(join(dir, "wasm", name.replace("vision-module", "vision_wasm_module_internal").replace(/^vision\./, "vision_wasm_internal.")));
  return {
    name: "face-library",
    config: () => ({ optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] } }),
    configureServer(dev) {
      dev.middlewares.use((req, res, next) => {
        const name = req.url?.replace(/^\/face\//, "").split("?")[0] ?? "";
        if (!req.url?.startsWith("/face/") || !devFiles[name]) return next();
        res.setHeader("Content-Type", devFiles[name]);
        res.end(read(name));
      });
    },
    generateBundle() {
      for (const name of Object.keys(files)) {
        const source = read(name);
        this.emitFile({ type: "asset", fileName: `face/${name}`, source });
        // Served in place of the original (http/static.ts): 14 MB becomes about 3.
        this.emitFile({ type: "asset", fileName: `face/${name}.br`, source: brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: source.length } }) });
      }
    },
  };
}

/**
 * Dev server only: lets `/bake.html` save the light maps it ray traces into the repository.
 * Only the fixed zone names are accepted, and the endpoint does not exist in a build.
 */
function lightmapSink(): Plugin {
  const images = join(import.meta.dirname, "public/lightmaps");
  const manifest = join(import.meta.dirname, "src/three/lightmaps.json");
  return {
    name: "lightmap-sink",
    apply: "serve",
    configureServer(dev) {
      dev.middlewares.use("/__lightmap/", (req, res, next) => {
        const [, zone, kind] = /^\/?((?:annex|lab|plant)(?:-real)?|lobby)-(light|ao|meta)$/.exec(req.url ?? "") ?? [];
        // A custom header forces a CORS preflight, so other sites open in the browser can't write here.
        if (req.method !== "POST" || !zone || req.headers["x-lightmap"] !== "1") return next();
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => chunks.push(c));
        req.on("end", () => {
          const body = Buffer.concat(chunks);
          if (kind === "meta") {
            const all = JSON.parse(readFileSync(manifest, "utf8")) as Record<string, unknown>;
            all[zone] = JSON.parse(body.toString("utf8"));
            writeFileSync(manifest, `${JSON.stringify(all, null, 2)}\n`);
            // Not watched (a reload would abort another zone's bake), so refresh it by hand.
            dev.moduleGraph.onFileChange(manifest);
          } else {
            mkdirSync(images, { recursive: true });
            writeFileSync(join(images, `${zone}-${kind}.webp`), body);
          }
          res.end("ok");
        });
      });
    },
  };
}

const server = "http://127.0.0.1:2690";

export default defineConfig({
  worker: { plugins: () => [faceLibraryQuiet()] },
  plugins: [react(), faceLibraryQuiet(), faceLibrary(), pdfStandardFonts(), lightmapSink()],
  server: {
    host: "127.0.0.1",
    port: 5390,
    strictPort: true,
    watch: { ignored: ["**/lightmaps.json"] },
    proxy: {
      "/api": { target: server },
      "/ws": { target: server, ws: true },
    },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1500,
  },
});
