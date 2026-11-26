import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registerWeb } from "../src/http/static";

let app: FastifyInstance;
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "mmivf-static-"));
  await mkdir(join(root, "assets"));
  await writeFile(join(root, "index.html"), '<!doctype html><script type="module" src="/assets/old.js"></script>');
  await writeFile(join(root, "assets/old.js"), 'console.log("old");');
  app = Fastify({ logger: false });
  app.get("/api/health", async () => ({ ok: true }));
  await registerWeb(app, root);
  await app.ready();
});
afterEach(async () => {
  if (app) await app.close();
  if (root) await rm(root, { recursive: true, force: true });
});

describe("built web assets", () => {
  it("serves new assets after an in-place rebuild without restarting the server", async () => {
    expect((await app.inject("/assets/old.js")).statusCode).toBe(200);
    await writeFile(join(root, "assets/new.js"), 'console.log("new");');
    await writeFile(join(root, "assets/new.css"), 'body{color:green}');
    await writeFile(join(root, "index.html"), '<!doctype html><script type="module" src="/assets/new.js"></script>');
    await rm(join(root, "assets/old.js"));
    const index = await app.inject("/");
    expect(index.body).toContain("/assets/new.js");
    expect(index.headers["cache-control"]).toBe("no-cache");
    const script = await app.inject("/assets/new.js");
    expect(script.statusCode).toBe(200);
    expect(script.headers["content-type"]).toMatch(/(?:javascript|ecmascript)/);
    expect(script.headers["cache-control"]).toContain("immutable");
    expect(script.body).toContain('console.log("new")');
    expect((await app.inject("/assets/new.css")).headers["content-type"]).toContain("text/css");
    const old = await app.inject({ url: "/assets/old.js", headers: { accept: "text/html" } });
    expect(old.statusCode).toBe(404);
    expect(old.headers["content-type"]).toContain("application/json");
  });

  it("never returns the HTML shell for missing scripts, styles, assets, or API routes", async () => {
    for (const url of ["/assets/missing.js", "/assets/missing", "/missing.css", "/missing.wasm", "/mmi-logo-missing.png", "/src/main.tsx", "/api/unknown", "/api", "/ws"]) {
      const res = await app.inject({ url, headers: { accept: "text/html" } });
      expect(res.statusCode, url).toBe(404);
      expect(res.headers["content-type"], url).toContain("application/json");
      expect(res.body, url).not.toContain("<!doctype");
    }
  });

  it("preserves HTML deep links while denying script/fetch requests to extensionless paths", async () => {
    const page = await app.inject({ url: "/factory/lobby?view=1", headers: { accept: "text/html" } });
    expect(page.statusCode).toBe(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(page.headers["cache-control"]).toBe("no-cache");
    for (const headers of [
      { accept: "*/*", "sec-fetch-dest": "script" },
      { accept: "application/json" },
      { accept: "text/html;q=0" },
      { accept: "text/html", "sec-fetch-dest": "empty" },
    ]) expect((await app.inject({ url: "/missing-module", headers })).statusCode).toBe(404);
    const health = await app.inject("/api/health");
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ ok: true });
  });
});
