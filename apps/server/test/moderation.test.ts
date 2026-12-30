import { CloseCode, DEFAULT_LOOK, LAB, MEETING_TABLES, constrainToWorld, elevatorZone, inOwnerRoom, layoutFor, standSpot, type Vec2 } from "@mmivf/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";
import { GRANT_MS, Moderation, REMOVE_IP_MS, REMOVE_MS } from "../src/moderation";
import { ORIGIN, openSocket, putMe, sessionCookie, sleep, startServer, upgradeStatus, type TestServer, type TestSocket } from "./helpers";

const OWNER_PIN = "owner-test-pin";
const STAFF_PIN = "staff-test-pin";

let server: TestServer;
const sockets: TestSocket[] = [];
let seq = 0;
beforeAll(async () => {
  server = await startServer(
    // Fast monotonic clock: long walks take milliseconds.
    { hub: { now: () => performance.now() * 40 }, unlockTriesPerMinute: 1000 },
    { ownerRoomPin: OWNER_PIN, staffPin: STAFF_PIN, trustProxy: 1 },
  );
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.ws.close();
  await sleep(40);
});
afterAll(async () => { if (server) await server.close(); });

async function guest(ip = "203.0.113.1") {
  const res = await fetch(`${server.base}/api/me`, {
    method: "PUT",
    headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": ip },
    body: JSON.stringify({ name: `Mod ${++seq}`, look: DEFAULT_LOOK }),
  });
  const cookie = sessionCookie(res)!;
  const s = await openSocket(server, cookie);
  sockets.push(s);
  const welcome = await s.next("welcome");
  return { s, cookie, id: welcome.selfId, name: `Mod ${seq}`, pos: welcome.players.find((p) => p.id === welcome.selfId)! as Vec2 };
}

function unlock(cookie: string | null, area: string, pin: string, on = server, origin: string | null = ORIGIN) {
  return fetch(`${on.base}/api/unlock`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ area, pin }),
  });
}

async function walk(s: TestSocket, from: Vec2, to: Vec2, e: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.3));
  for (let i = 1; i <= steps; i++) {
    s.send({ t: "move", x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps, ry: 0, e });
    await sleep(6);
  }
}

/** Rides to floor 2 and walks to the owner room's door. */
async function toOwnerDoor(g: Awaited<ReturnType<typeof guest>>): Promise<Vec2> {
  const lift = elevatorZone(1);
  await walk(g.s, g.pos, { x: -5.5, z: 6 }, 0);
  await walk(g.s, { x: -5.5, z: 6 }, { x: -5.5, z: -3.6 }, 0);
  await walk(g.s, { x: -5.5, z: -3.6 }, lift, 0);
  g.s.send({ t: "floor", floor: 2 });
  const w = await g.s.next("welcome", (m) => m.floor === 2);
  const at = w.players.find((p) => p.id === g.id)!;
  await walk(g.s, at, { x: 12, z: -7.7 }, 1);
  await walk(g.s, { x: 12, z: -7.7 }, { x: -0.8, z: -7.8 }, 1);
  return { x: -0.8, z: -7.8 };
}

const DOOR = { x: -1.55, z: -7.8 };
const INSIDE = { x: -2.6, z: -7.8 };

describe("owner's room", () => {
  it("closes the door only for guests without access", () => {
    expect(constrainToWorld(DOOR, layoutFor(2, true))).toEqual(DOOR);
    expect(constrainToWorld(DOOR, layoutFor(2, false))).not.toEqual(DOOR);
    expect(inOwnerRoom(2, LAB.mezz.table)).toBe(true);
    expect(inOwnerRoom(2, { x: -0.8, z: -7.8 })).toBe(false);
    expect(inOwnerRoom(2, { x: -8, z: -5 })).toBe(false);
    expect(inOwnerRoom(1, LAB.mezz.table)).toBe(false);
  });

  it("keeps a guest out, by walking, jumping and sitting, until the PIN is right", async () => {
    const g = await guest();
    expect(await g.s.next("access")).toMatchObject({ owner: false, staff: false });
    const door = await toOwnerDoor(g);

    // A modified client: one long step past the door.
    let mark = g.s.messages.length;
    g.s.send({ t: "move", ...INSIDE, ry: 0, e: 1 });
    const back = await g.s.next("correct", (m) => g.s.messages.indexOf(m) >= mark);
    expect(inOwnerRoom(2, back)).toBe(false);

    // The nearest chair is within arm's reach of the wall, but not for them.
    const table = MEETING_TABLES[2].find((t) => t.id === "owner")!;
    mark = g.s.messages.length;
    g.s.send({ t: "sit", table: "owner", seat: 0 });
    await g.s.next("error", (m) => g.s.messages.indexOf(m) >= mark && m.code === "seat_denied");

    expect((await unlock(g.cookie, "owner", "wrong-pin")).status).toBe(403);
    expect((await unlock(g.cookie, "owner", OWNER_PIN)).status).toBe(200);
    expect(await g.s.next("access", (m) => m.owner)).toMatchObject({ owner: true, staff: false });

    const seat = table.seats.map((s, i) => ({ i, spot: standSpot(table, s) })).sort((a, b) => b.spot.x - a.spot.x)[0]!;
    await walk(g.s, door, { x: -3, z: -7.8 }, 1);
    await walk(g.s, { x: -3, z: -7.8 }, seat.spot, 1);
    g.s.send({ t: "sit", table: "owner", seat: seat.i });
    const call = await g.s.next("call", (m) => m.call !== null);
    expect(call.call!.table).toBe("owner");
  });

  it("refuses the owner's chairs even to a guest standing right beside the wall", async () => {
    const g = await guest();
    await toOwnerDoor(g);
    // South wall: the chairs are about two metres away on the other side.
    await walk(g.s, { x: -0.8, z: -7.8 }, { x: -0.8, z: -6.3 }, 1);
    await walk(g.s, { x: -0.8, z: -6.3 }, { x: -4, z: -4.6 }, 1);
    for (let seat = 0; seat < 4; seat++) g.s.send({ t: "sit", table: "owner", seat });
    await sleep(80);
    expect(g.s.messages.some((m) => m.t === "call" && m.call !== null)).toBe(false);
  });
});

describe("PIN entry", () => {
  it("needs a checked-in guest, an allowed origin and a valid body", async () => {
    const g = await guest();
    expect((await unlock(null, "staff", STAFF_PIN)).status).toBe(401);
    expect((await unlock(g.cookie, "staff", STAFF_PIN, server, null)).status).toBe(403);
    expect((await unlock(g.cookie, "roof", STAFF_PIN)).status).toBe(400);
    expect((await unlock(g.cookie, "staff", OWNER_PIN)).status).toBe(403);
  });

  it("limits tries, and says so when no PIN is set", async () => {
    const other = await startServer({ unlockTriesPerMinute: 2 });
    try {
      const { res } = await putMe(other, { name: "Pin Guest", look: DEFAULT_LOOK });
      const cookie = sessionCookie(res)!;
      expect((await unlock(cookie, "owner", "anything", other)).status).toBe(503);
      expect((await unlock(cookie, "staff", "anything", other)).status).toBe(503);
      expect((await unlock(cookie, "staff", "anything", other)).status).toBe(429);
      expect(await (await fetch(`${other.base}/api/info`)).json()).toEqual({ whatsapp: null, retentionDays: 90, faceScan: "required" });
    } finally {
      await other.close();
    }
  });
});

describe("staff", () => {
  async function staff() {
    const g = await guest("203.0.113.9");
    expect((await unlock(g.cookie, "staff", STAFF_PIN)).status).toBe(200);
    expect(await g.s.next("access", (m) => m.staff)).toMatchObject({ owner: true, staff: true });
    return g;
  }

  it("lists the building for staff only and ignores ordinary guests' staff messages", async () => {
    const boss = await staff();
    const a = await guest();
    const b = await guest();
    const list = await boss.s.next("staff_guests", (m) => m.guests.some((x) => x.id === b.id));
    expect(list.guests.find((x) => x.id === a.id)).toEqual({ id: a.id, name: a.name, floor: 1, muted: false, staff: false });
    a.s.send({ t: "staff_mute", id: b.id, on: true });
    a.s.send({ t: "staff_remove", id: b.id });
    await sleep(60);
    expect(a.s.messages.some((m) => m.t === "staff_guests")).toBe(false);
    b.s.send({ t: "chat", text: "still here" });
    await a.s.next("chat", (m) => m.msg.text === "still here");
  });

  it("mutes a guest, takes their messages down, and gives the chat back", async () => {
    const boss = await staff();
    const a = await guest();
    const b = await guest();
    a.s.send({ t: "chat", text: "rude words" });
    const said = await b.s.next("chat", (m) => m.msg.text === "rude words");
    boss.s.send({ t: "staff_mute", id: a.id, on: true });
    expect((await b.s.next("chat_removed")).ids).toEqual([said.msg.id]);
    await a.s.next("error", (m) => m.code === "muted");
    a.s.send({ t: "chat", text: "more rude words" });
    await sleep(60);
    expect(b.s.messages.some((m) => m.t === "chat" && m.msg.text === "more rude words")).toBe(false);
    const late = await guest();
    const welcome = await late.s.next("welcome");
    expect(welcome.chat.some((m) => m.text.includes("rude"))).toBe(false);
    boss.s.send({ t: "staff_mute", id: a.id, on: false });
    await a.s.next("error", (m) => m.code === "muted" && m.message.en.includes("again"));
    a.s.send({ t: "chat", text: "sorry" });
    await b.s.next("chat", (m) => m.msg.text === "sorry");
  });

  it("removes a guest from every tab and keeps them out, without touching neighbours", async () => {
    const boss = await staff();
    const ip = "198.51.100.7";
    const a = await guest(ip);
    const neighbour = await guest(ip);
    const second = await openSocket(server, a.cookie);
    sockets.push(second);
    await second.next("welcome");
    boss.s.send({ t: "staff_remove", id: a.id });
    expect((await a.s.closed).code).toBe(CloseCode.Removed);
    expect((await second.closed).code).toBe(CloseCode.Removed);
    await neighbour.s.next("leave", (m) => m.id === a.id);

    expect(await upgradeStatus(server, { cookie: a.cookie, origin: ORIGIN })).toBe(403);
    expect(await (await fetch(`${server.base}/api/me`, { headers: { cookie: a.cookie } })).json()).toEqual({ guest: null, removed: true });
    expect((await unlock(a.cookie, "staff", STAFF_PIN)).status).toBe(401);
    expect((await fetch(`${server.base}/api/voice`, { headers: { cookie: a.cookie } })).status).toBe(401);
    const put = (cookie: string | null, from: string) =>
      fetch(`${server.base}/api/me`, {
        method: "PUT",
        headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": from, ...(cookie ? { cookie } : {}) },
        body: JSON.stringify({ name: "Back Again", look: DEFAULT_LOOK }),
      });
    expect((await put(a.cookie, ip)).status).toBe(403);
    expect((await put(null, ip)).status).toBe(403); // a fresh check-in from the same address
    expect((await put(neighbour.cookie, ip)).status).toBe(200);
    expect((await put(null, "198.51.100.8")).status).toBe(200);
  });

  it("protects fellow staff", async () => {
    const boss = await staff();
    const other = await staff();
    boss.s.send({ t: "staff_remove", id: other.id });
    await boss.s.next("error", (m) => m.code === "staff");
    expect(other.s.ws.readyState).toBe(other.s.ws.OPEN);
  });
});

describe("moderation store and settings", () => {
  it("lets grants and bans run out, and never bans a loopback proxy", () => {
    let now = 1_000;
    const m = new Moderation(() => now);
    m.grantOwner("a");
    m.saw("b", "198.51.100.1");
    m.saw("c", "127.0.0.1");
    m.remove("b");
    m.remove("c");
    expect(m.hasOwnerAccess("a")).toBe(true);
    expect(m.isAddressRemoved("198.51.100.1")).toBe(true);
    expect(m.isAddressRemoved("127.0.0.1")).toBe(false);
    now += REMOVE_IP_MS;
    expect(m.isAddressRemoved("198.51.100.1")).toBe(false);
    expect(m.isRemoved("b")).toBe(true);
    now += Math.max(REMOVE_MS, GRANT_MS);
    expect(m.isRemoved("b")).toBe(false);
    expect(m.hasOwnerAccess("a")).toBe(false);
  });

  it("checks PINs and the WhatsApp number at start-up", () => {
    const env = { ALLOWED_ORIGINS: ORIGIN, DATABASE_URL: "postgres://x" };
    expect(loadConfig(env)).toMatchObject({ ownerRoomPin: null, staffPin: null, whatsapp: null });
    expect(loadConfig({ ...env, CONTACT_WHATSAPP: "+62 812-3456-7890" }).whatsapp).toBe("https://wa.me/6281234567890");
    expect(loadConfig({ ...env, CONTACT_WHATSAPP: "https://crm.example.com/website/" }).whatsapp).toBe("https://crm.example.com/website/");
    expect(() => loadConfig({ ...env, CONTACT_WHATSAPP: "javascript:alert(1)" })).toThrow(/https/);
    expect(() => loadConfig({ ...env, CONTACT_WHATSAPP: "0812 3456 7890" })).toThrow(/international/);
    expect(() => loadConfig({ ...env, OWNER_ROOM_PIN: "123" })).toThrow(/OWNER_ROOM_PIN/);
    expect(() => loadConfig({ ...env, OWNER_ROOM_PIN: "same-pin-1", STAFF_PIN: "same-pin-1" })).toThrow(/different/);
  });
});
