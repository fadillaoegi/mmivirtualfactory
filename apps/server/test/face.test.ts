import { DEFAULT_LOOK, FACE_PATCH_SIZE, FACE_POINTS, jpegSize, type Face, type Look } from "@mmivf/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORIGIN, openSocket, putMe, sessionCookie, startServer, type TestServer } from "./helpers";

let server: TestServer;
beforeAll(async () => {
  server = await startServer();
});
afterAll(async () => {
  if (server) await server.close();
});

/** The start and end of a JPEG of the given size: all the server reads. */
function jpeg(width: number, height = width): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 17, 0, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);
}
const face = (over: Partial<Face> = {}): Face => ({ image: jpeg(FACE_PATCH_SIZE).toString("base64"), shape: Array.from({ length: FACE_POINTS * 3 }, (_, i) => (i % 900) - 450), skin: [190, 140, 110], iris: [70, 45, 30], ...over });
const call = (method: string, path: string, cookie: string | null, body?: unknown, origin = ORIGIN) =>
  fetch(`${server.base}${path}`, { method, headers: { origin, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const checkIn = async (name: string, look: unknown = DEFAULT_LOOK) => sessionCookie((await putMe(server, { name, look })).res)!;
const lookOf = async (res: Response) => ((await res.json()) as { guest: { look: Look } }).guest.look;

describe("scanned faces", () => {
  it("shows a guest's face to checked-in guests only, and to the room at once", async () => {
    const a = await checkIn("Face A");
    const b = await checkIn("Face B");
    const sb = await openSocket(server, b);
    const sa = await openSocket(server, a);
    const look = await lookOf(await call("PUT", "/api/me/face", a, face()));
    expect(look.face).toMatch(/^[0-9a-f-]{36}$/);
    expect((await sb.next("profile", (m) => m.look.face !== undefined)).look.face).toBe(look.face);
    const seen = await call("GET", `/api/faces/${look.face}`, b);
    expect(seen.headers.get("cache-control")).toBe("no-store");
    expect(await seen.json()).toEqual(face());
    expect((await call("GET", `/api/faces/${look.face}`, null)).status).toBe(401);
    // Changing the profile keeps the face; a new scan replaces it and the old one is gone.
    expect((await lookOf(await call("PUT", "/api/me", a, { name: "Face A", look: DEFAULT_LOOK }))).face).toBe(look.face);
    const next = await lookOf(await call("PUT", "/api/me/face", a, face({ skin: [90, 60, 40] })));
    expect(next.face).not.toBe(look.face);
    expect((await call("GET", `/api/faces/${look.face}`, b)).status).toBe(404);
    sa.ws.close();
    sb.ws.close();
  });

  it("never lets a guest wear someone else's face", async () => {
    const a = await checkIn("Owner");
    const { face: id } = await lookOf(await call("PUT", "/api/me/face", a, face()));
    const thief = await putMe(server, { name: "Thief", look: { ...DEFAULT_LOOK, face: id } });
    expect((thief.json["guest"] as { look: Look }).look.face).toBeUndefined();
    const again = await call("PUT", "/api/me", sessionCookie(thief.res), { name: "Thief", look: { ...DEFAULT_LOOK, face: id } });
    expect((await lookOf(again)).face).toBeUndefined();
  });

  it("deletes the face on request and together with the guest", async () => {
    const a = await checkIn("Leaving");
    const b = await checkIn("Watching");
    const first = await lookOf(await call("PUT", "/api/me/face", a, face()));
    expect((await lookOf(await call("DELETE", "/api/me/face", a))).face).toBeUndefined();
    expect((await call("GET", `/api/faces/${first.face}`, b)).status).toBe(404);
    const second = await lookOf(await call("PUT", "/api/me/face", a, face()));
    await call("DELETE", "/api/me", a);
    expect((await call("GET", `/api/faces/${second.face}`, b)).status).toBe(404);
    expect((await server.pool.query("SELECT 1 FROM faces WHERE id = $1", [second.face])).rowCount).toBe(0);
  });

  it("refuses anything that is not a scan", async () => {
    const a = await checkIn("Tester");
    const bad = [{}, face({ image: Buffer.from("<svg/>").toString("base64") }), face({ image: jpeg(FACE_PATCH_SIZE * 2).toString("base64") }), face({ shape: [1, 2, 3] }), face({ skin: [1, 2, 999] }), { ...face(), name: "x" }];
    for (const body of bad) expect((await call("PUT", "/api/me/face", a, body)).status).toBe(400);
    expect((await call("PUT", "/api/me/face", a, face(), "https://evil.example")).status).toBe(403);
    expect((await call("PUT", "/api/me/face", null, face())).status).toBe(401);
    expect((await call("GET", "/api/faces/x' OR 1=1", a)).status).toBe(404);
  });

  it("reads JPEG sizes", () => {
    expect(jpegSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xd9]))).toBeNull();
  });
});

describe("with the face scan off", () => {
  it("does not accept faces", async () => {
    const off = await startServer({}, { faceScan: "off" });
    const cookie = sessionCookie((await putMe(off, { name: "Nobody", look: DEFAULT_LOOK })).res)!;
    const res = await fetch(`${off.base}/api/me/face`, { method: "PUT", headers: { origin: ORIGIN, cookie, "content-type": "application/json" }, body: JSON.stringify(face()) });
    expect(res.status).toBe(404);
    await off.close();
  });
});
