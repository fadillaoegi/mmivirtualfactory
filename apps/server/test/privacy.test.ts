import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CloseCode, DEFAULT_LOOK } from "@mmivf/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GuestRepository } from "../src/db/guests";
import { ORIGIN, openSocket, putMe, sessionCookie, startServer, type TestServer } from "./helpers";

let server: TestServer;
let dist: string;
beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), "mmivf-"));
  await writeFile(join(dist, "index.html"), '<!doctype html><meta property="og:image" content="/share.jpg" /><meta property="og:url" content="/" /><img src="/a.png">');
  await writeFile(join(dist, "worker.js"), "self.onmessage = null;");
  server = await startServer({}, { webDist: dist, allowedOrigins: new Set([ORIGIN, "https://visit.example.com"]) });
});
afterAll(async () => {
  if (server) await server.close();
  await rm(dist, { recursive: true, force: true });
});

const del = (cookie: string | null, origin: string | null = ORIGIN) =>
  fetch(`${server.base}/api/me`, { method: "DELETE", headers: { ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) } });
const me = async (cookie: string) => (await (await fetch(`${server.base}/api/me`, { headers: { cookie } })).json()) as { guest: unknown };

describe("guest data", () => {
  it("deletes a guest on request: profile, chat lines, open tabs and cookie", async () => {
    const a = sessionCookie((await putMe(server, { name: "Leaving", look: DEFAULT_LOOK })).res)!;
    const b = sessionCookie((await putMe(server, { name: "Staying", look: DEFAULT_LOOK })).res)!;
    const sa = await openSocket(server, a);
    const sb = await openSocket(server, b);
    sa.send({ t: "chat", text: "forget me" });
    const line = await sb.next("chat", (m) => m.msg.text === "forget me");

    expect((await del(a, null)).status).toBe(403);
    expect((await me(a)).guest).not.toBeNull();
    const res = await del(a);
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()[0]).toMatch(/^mmivf_sid=;.*Expires=Thu, 01 Jan 1970/);
    expect((await sa.closed).code).toBe(CloseCode.Forgotten);
    expect((await sb.next("chat_removed")).ids).toEqual([line.msg.id]);
    expect((await me(a)).guest).toBeNull();
    expect((await me(b)).guest).not.toBeNull();
    expect((await del(null)).status).toBe(204);
    sb.ws.close();
  });

  it("deletes guests who stayed away too long, and nobody else", async () => {
    const old = sessionCookie((await putMe(server, { name: "Long Gone", look: DEFAULT_LOOK })).res)!;
    const recent = sessionCookie((await putMe(server, { name: "Recent", look: DEFAULT_LOOK })).res)!;
    await server.pool.query("UPDATE guests SET last_seen_at = now() - interval '91 days' WHERE name = 'Long Gone'");
    await server.pool.query("UPDATE guests SET last_seen_at = now() - interval '89 days' WHERE name = 'Recent'");
    expect(await new GuestRepository(server.pool).deleteInactive(90)).toBeGreaterThanOrEqual(1);
    expect((await me(old)).guest).toBeNull();
    expect((await me(recent)).guest).not.toBeNull();
  });
});

describe("link preview", () => {
  it("serves absolute preview addresses on every page, and changes nothing else", async () => {
    for (const path of ["/", "/index.html", "/some/page"]) {
      const res = await fetch(`${server.base}${path}`, { headers: { accept: "text/html" } });
      expect(res.status, path).toBe(200);
      expect(res.headers.get("content-security-policy"), path).toContain("default-src 'self'");
      const html = await res.text();
      expect(html).toContain('og:image" content="https://visit.example.com/share.jpg"');
      expect(html).toContain('og:url" content="https://visit.example.com/"');
      expect(html).toContain('src="/a.png"');
    }
  });

  it("sends the content policy with scripts too: a worker obeys the header of its own file", async () => {
    const res = await fetch(`${server.base}/worker.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("connect-src 'self' ws: wss:");
  });
});
