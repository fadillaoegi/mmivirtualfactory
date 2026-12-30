import { DEFAULT_LOOK, FLOOR_LAYOUTS, MEETING_TABLES, constrainToWorld, findSeat, standSpot, type ServerMessage, type Vec2 } from "@mmivf/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ORIGIN, openSocket, putMe, sessionCookie, sleep, startServer, type TestServer, type TestSocket } from "./helpers";

let server: TestServer;
const sockets: TestSocket[] = [];
let guestSeq = 0;
beforeAll(async () => {
  // Seat/call tests use a faster monotonic clock; movement enforcement has its own real-time suite.
  server = await startServer({ hub: { now: () => performance.now() * 20 } });
  await server.pool.query("TRUNCATE guests CASCADE");
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.ws.close();
  await sleep(40);
});
afterAll(async () => { if (server) await server.close(); });

async function guest() {
  const result = await putMe(server, { name: `Meet ${++guestSeq}`, look: DEFAULT_LOOK });
  const cookie = sessionCookie(result.res)!;
  const s = await openSocket(server, cookie);
  sockets.push(s);
  const welcome = await s.next("welcome");
  return { s, cookie, id: welcome.selfId, pos: welcome.players.find((p) => p.id === welcome.selfId)! };
}

async function walk(s: TestSocket, from: Vec2, to: Vec2) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.35));
  for (let i = 1; i <= steps; i++) {
    s.send({ t: "move", x: from.x + (to.x - from.x) * i / steps, z: from.z + (to.z - from.z) * i / steps, ry: 0, e: 0 });
    await sleep(8);
  }
}

async function sit(g: Awaited<ReturnType<typeof guest>>, index = 0, otherTable = false) {
  const table = MEETING_TABLES[1][otherTable ? 3 : 1]!;
  const seat = table.seats[index]!;
  const spot = standSpot(table, seat);
  if (!otherTable && index === 3) {
    await walk(g.s, g.pos, { x: -5.5, z: 5 });
    await walk(g.s, { x: -5.5, z: 5 }, spot);
  } else await walk(g.s, g.pos, spot);
  g.s.send({ t: "sit", table: table.id, seat: index });
  await g.s.next("seat", (m) => m.id === g.id && m.seat?.table === table.id && m.seat.seat === index);
  const call = await g.s.next("call", (m) => m.call !== null);
  return { table, seat, spot, call: call.call! };
}

function after<T extends ServerMessage["t"]>(s: TestSocket, mark: number, type: T, where: (m: Extract<ServerMessage, { t: T }>) => boolean = () => true) {
  return s.next(type, (m) => s.messages.indexOf(m) >= mark && where(m));
}

describe("seated table meetings", () => {
  it("authenticates ICE settings and permits devices only for this site", async () => {
    expect((await fetch(`${server.base}/api/voice`)).status).toBe(401);
    const g = await guest();
    const res = await fetch(`${server.base}/api/voice`, { headers: { cookie: g.cookie } });
    expect(await res.json()).toEqual({ iceServers: [] });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("permissions-policy")).toContain("camera=(self)");
    expect(res.headers.get("permissions-policy")).toContain("microphone=(self)");
  });

  it("rejects distant, foreign-floor and occupied chairs; releases a chair on standing", async () => {
    const a = await guest();
    for (const table of ["lobby-1", "lab-1", "fake"]) {
      const mark = a.s.messages.length;
      a.s.send({ t: "sit", table, seat: 0 });
      await after(a.s, mark, "error", (m) => m.code === "seat_denied");
    }
    const found = await sit(a);
    expect(found.call.members).toMatchObject([{ id: a.id, mic: false, cam: null, screen: null }]);
    const b = await guest();
    await walk(b.s, b.pos, found.spot);
    b.s.send({ t: "sit", table: found.table.id, seat: 0 });
    await b.s.next("error", (m) => m.code === "seat_denied");
    a.s.send({ t: "stand" });
    await a.s.next("call", (m) => m.call === null);
    b.s.send({ t: "sit", table: found.table.id, seat: 0 });
    await b.s.next("call", (m) => m.call?.members.some((m) => m.id === b.id) ?? false);
  });

  it("isolates members and signaling by table, and allows only one screen presenter", async () => {
    const a = await guest(), b = await guest(), c = await guest(), standing = await guest();
    await sit(a);
    await sit(b, 3);
    await sit(c, 1, true);
    const cMark = c.s.messages.length, standingMark = standing.s.messages.length;
    // A is the table's host (seated first), so presenting starts without asking.
    a.s.send({ t: "present_request", mode: "screen" });
    await a.s.next("presentation", (m) => m.p?.presenter === a.id && m.p.mode === "screen");
    a.s.send({ t: "media", mic: true, cam: "camera-a", screen: "screen-a" });
    await b.s.next("call", (m) => m.call?.members.some((p) => p.id === a.id && p.mic && p.cam === "camera-a" && p.screen === "screen-a") ?? false);
    const offer = { kind: "offer", sdp: "v=0\r\n" } as const;
    a.s.send({ t: "signal", to: b.id, data: offer });
    expect((await b.s.next("signal", (m) => m.from === a.id)).data).toEqual(offer);
    a.s.send({ t: "signal", to: c.id, data: offer });
    c.s.send({ t: "signal", to: a.id, data: offer });
    standing.s.send({ t: "media", mic: true, cam: "forged-camera", screen: null });
    standing.s.send({ t: "signal", to: a.id, data: offer });
    const aMark = a.s.messages.length;
    b.s.send({ t: "media", mic: true, cam: null, screen: "screen-b" });
    await b.s.next("error", (m) => m.code === "screen_busy");
    const updated = await after(a.s, aMark, "call");
    expect(updated.call?.members.find((m) => m.id === b.id)?.screen).toBeNull();
    expect(updated.call?.members.find((m) => m.id === a.id)?.screen).toBe("screen-a");
    await sleep(60);
    expect(c.s.messages.slice(cMark).some((m) => m.t === "signal" || m.t === "call")).toBe(false);
    expect(standing.s.messages.slice(standingMark).some((m) => m.t === "signal" || m.t === "call")).toBe(false);
    expect(a.s.messages.some((m) => m.t === "signal" && (m.from === c.id || m.from === standing.id))).toBe(false);
  });

  it("delivers meeting chat to the call's members only, checked like floor chat", async () => {
    const a = await guest(), b = await guest(), c = await guest(), standing = await guest();
    await sit(a);
    await sit(b, 3);
    await sit(c, 1, true);
    const cMark = c.s.messages.length, standingMark = standing.s.messages.length;
    a.s.send({ t: "call_chat", text: "  Halo tim!  " });
    const got = await b.s.next("call_chat");
    expect(got.msg).toMatchObject({ from: a.id, text: "Halo tim!" });
    expect((await a.s.next("call_chat")).msg.id).toBe(got.msg.id);
    // Not seated: refused with a notice, nothing delivered.
    standing.s.send({ t: "call_chat", text: "boleh ikut?" });
    await standing.s.next("error", (m) => m.code === "call_chat");
    // Same text rules as the floor chat.
    a.s.send({ t: "call_chat", text: "   " });
    await a.s.next("error", (m) => m.code === "chat_invalid");
    await sleep(60);
    expect(c.s.messages.slice(cMark).some((m) => m.t === "call_chat" || m.t === "chat")).toBe(false);
    expect(standing.s.messages.slice(standingMark).some((m) => m.t === "call_chat" || m.t === "chat")).toBe(false);
    expect(b.s.messages.some((m) => m.t === "call_chat" && m.msg.from === standing.id)).toBe(false);
    // Shares the per-guest rate limit.
    for (let i = 0; i < 10; i++) b.s.send({ t: "call_chat", text: `spam ${i}` });
    await b.s.next("error", (m) => m.code === "chat_rate_limited");
  });

  it("locks seated movement, stands on clear floor and clears media before rejoining", async () => {
    const a = await guest();
    const found = await sit(a);
    a.s.send({ t: "media", mic: true, cam: "camera-a", screen: null });
    await a.s.next("call", (m) => m.call?.members[0]?.mic === true);
    a.s.send({ t: "move", x: 0, z: 0, ry: 2, e: 0 });
    a.s.send({ t: "floor", floor: 2 });
    await a.s.next("error", (m) => m.code === "seat_denied");
    const newcomer = await guest();
    const view = await newcomer.s.next("welcome");
    const seated = view.players.find((p) => p.id === a.id)!;
    expect(seated.seat).toEqual({ table: found.table.id, seat: 0 });
    expect(seated.x).toBeCloseTo(found.seat.x);
    const mark = a.s.messages.length;
    a.s.send({ t: "stand" });
    const stood = await after(a.s, mark, "seat", (m) => m.id === a.id && m.seat === null);
    const free = constrainToWorld(stood, FLOOR_LAYOUTS[1]);
    expect(free.x).toBeCloseTo(stood.x);
    expect(free.z).toBeCloseTo(stood.z);
    await after(a.s, mark, "call", (m) => m.call === null);
    a.s.send({ t: "sit", table: found.table.id, seat: 0 });
    const rejoined = await after(a.s, mark, "call", (m) => m.call !== null);
    expect(rejoined.call?.members[0]).toMatchObject({ mic: false, cam: null, screen: null });
  });

  it("removes disconnected members and makes their seat available again", async () => {
    const a = await guest(), b = await guest();
    const found = await sit(a);
    await sit(b, 3);
    const mark = b.s.messages.length;
    a.s.ws.close();
    await after(b.s, mark, "call", (m) => m.call?.members.length === 1);
    const c = await guest();
    await walk(c.s, c.pos, found.spot);
    c.s.send({ t: "sit", table: found.table.id, seat: 0 });
    await c.s.next("call", (m) => m.call?.members.length === 2);
  });
});

describe("table presentations (ported from Ghostel)", () => {
  const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  const slidesUrl = (floor: number, table: string) => `${server.base}/api/tables/${floor}/${table}/slides`;
  const upload = (cookie: string, floor: number, table: string, body: Buffer) =>
    fetch(slidesUrl(floor, table), { method: "POST", headers: { cookie, origin: ORIGIN, "content-type": "application/pdf" }, body });

  it("lets the host present, others ask and the host decide", async () => {
    const a = await guest(), b = await guest(), outsider = await guest();
    const { table } = await sit(a);
    await sit(b, 3);
    const call = await b.s.next("call", (m) => m.call?.members.length === 2);
    expect(call.call?.host).toBe(a.id);

    // B is not the host: asking puts a request in front of A only.
    b.s.send({ t: "present_request", mode: "pdf" });
    await b.s.next("error", (m) => m.code === "present");
    const asked = await a.s.next("present_requests", (m) => m.requests.length === 1);
    expect(asked.requests[0]).toMatchObject({ id: b.id, mode: "pdf" });
    expect(b.s.messages.some((m) => m.t === "present_requests" && m.requests.length > 0)).toBe(false);

    // Only the host decides; B cannot approve itself.
    b.s.send({ t: "present_decide", id: b.id, allow: true });
    await sleep(60);
    expect(b.s.messages.some((m) => m.t === "presentation" && m.p !== null)).toBe(false);
    a.s.send({ t: "present_decide", id: b.id, allow: true });
    await b.s.next("presentation", (m) => m.p?.presenter === b.id && m.p.mode === "pdf" && m.p.file === null);
    await a.s.next("presentation", (m) => m.p?.presenter === b.id);

    // Slides: only the approved presenter uploads, only PDFs, only seated members download.
    expect((await upload(a.cookie, 1, table.id, PDF)).status).toBe(403);
    expect((await upload(b.cookie, 1, table.id, Buffer.from("not a pdf"))).status).toBe(415);
    expect((await upload(b.cookie, 1, table.id, PDF)).status).toBe(204);
    const withFile = await a.s.next("presentation", (m) => m.p?.file !== null && m.p?.file !== undefined);
    const token = withFile.p!.file!;
    const got = await fetch(`${slidesUrl(1, table.id)}/${token}`, { headers: { cookie: a.cookie } });
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("application/pdf");
    expect(Buffer.from(await got.arrayBuffer()).equals(PDF)).toBe(true);
    expect((await fetch(`${slidesUrl(1, table.id)}/${token}`, { headers: { cookie: outsider.cookie } })).status).toBe(404);
    expect(outsider.s.messages.some((m) => m.t === "presentation" || m.t === "present_requests")).toBe(false);

    // The presenter turns pages for everyone; the host may stop it, which deletes the slides.
    b.s.send({ t: "present_page", page: 3, pages: 5 });
    await a.s.next("presentation", (m) => m.p?.page === 3 && m.p.pages === 5);
    a.s.send({ t: "present_stop" });
    await b.s.next("presentation", (m) => m.p === null);
    expect((await fetch(`${slidesUrl(1, table.id)}/${token}`, { headers: { cookie: a.cookie } })).status).toBe(404);
  });

  it("ends a presentation when the presenter stands, and hands host rights on", async () => {
    const a = await guest(), b = await guest();
    await sit(a);
    await sit(b, 3);
    a.s.send({ t: "present_request", mode: "screen" });
    await b.s.next("presentation", (m) => m.p?.presenter === a.id);
    a.s.send({ t: "media", mic: false, cam: null, screen: "screen-a" });
    await b.s.next("call", (m) => m.call?.members.some((p) => p.id === a.id && p.screen === "screen-a") ?? false);
    a.s.send({ t: "stand" });
    await b.s.next("presentation", (m) => m.p === null);
    const after = await b.s.next("call", (m) => m.call?.members.length === 1);
    expect(after.call?.host).toBe(b.id);
    // B is host now and presents directly.
    b.s.send({ t: "present_request", mode: "pdf" });
    await b.s.next("presentation", (m) => m.p?.presenter === b.id);
  });
});

describe("TURN relay credentials", () => {
  it("hands short-lived HMAC credentials to checked-in guests only", async () => {
    const turnServer = await startServer({}, { turn: { urls: ["turn:turn.example.test:3478"], secret: "s".repeat(40), ttlSeconds: 3600 } });
    try {
      expect((await fetch(`${turnServer.base}/api/voice`)).status).toBe(401);
      const { res } = await putMe(turnServer, { name: "Relay", look: DEFAULT_LOOK });
      const voice = (await (await fetch(`${turnServer.base}/api/voice`, { headers: { cookie: sessionCookie(res)! } })).json()) as {
        iceServers: { urls: string[]; username: string; credential: string }[];
        ttl: number;
      };
      const turn = voice.iceServers.find((s) => s.username)!;
      expect(turn.urls).toEqual(["turn:turn.example.test:3478"]);
      expect(turn.username).toMatch(/^\d+:mmivf$/);
      const expiry = Number(turn.username.split(":")[0]);
      expect(expiry - Date.now() / 1000).toBeGreaterThan(3500);
      const { createHmac } = await import("node:crypto");
      expect(turn.credential).toBe(createHmac("sha1", "s".repeat(40)).update(turn.username).digest("base64"));
      expect(voice.ttl).toBe(3600);
    } finally {
      await turnServer.close();
    }
  });
});
