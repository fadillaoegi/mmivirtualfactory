import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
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
  plugins: [react(), pdfStandardFonts(), lightmapSink()],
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
