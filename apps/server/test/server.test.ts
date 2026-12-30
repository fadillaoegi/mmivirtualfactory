import { DEFAULT_LOOK, elevatorDoor, elevatorZone } from "@mmivf/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORIGIN, openSocket, putMe, sessionCookie, sleep, startServer, upgradeStatus, type TestServer } from "./helpers";

let server: TestServer;

beforeAll(async () => {
  server = await startServer();
  await server.pool.query("TRUNCATE guests CASCADE");
});
afterAll(async () => {
  await server.close();
});

async function checkIn(name: string): Promise<string> {
  const { res } = await putMe(server, { name, look: DEFAULT_LOOK });
  expect(res.status).toBe(200);
  const cookie = sessionCookie(res);
  expect(cookie).not.toBeNull();
  return cookie as string;
}

/** Walks a socket to the elevator in steps the server accepts. */
async function walkTo(socket: Awaited<ReturnType<typeof openSocket>>, from: { x: number; z: number }, to: { x: number; z: number }, epoch = 0) {
  const steps = 60;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    socket.send({ t: "move", x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, ry: 0, e: epoch });
    await sleep(25);
  }
}

describe("guest sessions", () => {
  it("creates a guest with an HttpOnly cookie and reads it back", async () => {
    const { res, json } = await putMe(server, { name: "Siti", look: DEFAULT_LOOK });
    expect(res.status).toBe(200);
    expect(json["guest"]).toMatchObject({ name: "Siti" });
    const raw = res.headers.getSetCookie().join(";");
    expect(raw).toMatch(/HttpOnly/i);
    const me = await fetch(`${server.base}/api/me`, { headers: { cookie: sessionCookie(res) as string } });
    expect(((await me.json()) as { guest: { name: string } }).guest.name).toBe("Siti");
  });

  it("rejects invalid profiles and foreign origins", async () => {
    expect((await putMe(server, { name: "x", look: DEFAULT_LOOK })).res.status).toBe(400);
    expect((await putMe(server, { name: "Budi", look: { ...DEFAULT_LOOK, hair: "nope" } })).res.status).toBe(400);
    expect((await putMe(server, { name: "Budi", look: DEFAULT_LOOK }, undefined, "https://evil.example")).res.status).toBe(403);
  });
});

describe("realtime presence", () => {
  it("refuses sockets without a session or from a foreign origin", async () => {
    expect(await upgradeStatus(server, { origin: ORIGIN })).toBe(401);
    const cookie = await checkIn("Rudi");
    expect(await upgradeStatus(server, { origin: "https://evil.example", cookie })).toBe(403);
  });

  it("shares joins, moves and chat on the same floor", async () => {
    const a = await openSocket(server, await checkIn("Ayu"));
    const wa = await a.next("welcome");
    expect(wa.floor).toBe(1);
    const b = await openSocket(server, await checkIn("Bayu"));
    const wb = await b.next("welcome");
    await a.next("join", (m) => m.player.id === wb.selfId);

    const self = wa.players.find((p) => p.id === wa.selfId) as { x: number; z: number };
    a.send({ t: "move", x: self.x + 0.5, z: self.z, ry: 1, e: 0 });
    const snap = await b.next("snap", (m) => m.p.some((r) => r[0] === wa.selfId));
    const row = snap.p.find((r) => r[0] === wa.selfId) as [string, number, number, number];
    expect(row[1]).toBeCloseTo(self.x + 0.5, 1);

    b.send({ t: "chat", text: "  halo   semua ‮ " });
    const chat = await a.next("chat");
    expect(chat.msg.text).toBe("halo semua");
    expect(chat.msg.name).toBe("Bayu");
    a.ws.close();
    b.ws.close();
  });

  it("does not let a guest teleport through walls", async () => {
    const a = await openSocket(server, await checkIn("Teleporter"));
    await a.next("welcome");
    a.send({ t: "move", x: 0, z: -30, ry: 0, e: 0 });
    const fix = await a.next("correct");
    expect(fix.z).toBeGreaterThan(-11);
    a.ws.close();
  });

  it("only changes floors at the elevator, and isolates floors", async () => {
    const a = await openSocket(server, await checkIn("Lift"));
    const w = await a.next("welcome");
    const b = await openSocket(server, await checkIn("Stay"));
    await b.next("welcome");

    // Far from the elevator: refused.
    a.send({ t: "floor", floor: 3 });
    await a.next("correct");
    expect(a.messages.filter((m) => m.t === "welcome")).toHaveLength(1);

    const self = w.players.find((p) => p.id === w.selfId) as { x: number; z: number };
    // The active lobby door is under the west mezzanine, beyond the central bench.
    const lobbyLift = elevatorZone(1);
    await walkTo(a, self, { x: -5.8, z: 5 });
    await walkTo(a, { x: -5.8, z: 5 }, { x: -5.8, z: -4.2 });
    await walkTo(a, { x: -5.8, z: -4.2 }, lobbyLift);
    a.send({ t: "floor", floor: 3 });
    const up = await a.next("welcome", (m) => m.floor === 3, 3000);
    expect(up.epoch).toBe(1);
    const upstairs = up.players.find((p) => p.id === w.selfId)!;
    expect(Math.abs(upstairs.x - elevatorDoor(3).x)).toBeLessThanOrEqual(0.6);
    expect(upstairs.z).toBeCloseTo(elevatorDoor(3).z + 1.7);
    await b.next("leave", (m) => m.id === w.selfId);

    // Chat on floor 3 does not reach the lobby.
    a.send({ t: "chat", text: "di lantai 3" });
    await a.next("chat");
    await sleep(150);
    expect(b.messages.some((m) => m.t === "chat" && m.msg.text === "di lantai 3")).toBe(false);

    // Going back must place the guest at the same photographed lobby door.
    a.send({ t: "floor", floor: 1 });
    const back = await a.next("welcome", (m) => m.floor === 1 && m.epoch === 2);
    const returned = back.players.find((p) => p.id === w.selfId)!;
    expect(Math.abs(returned.x - elevatorDoor(1).x)).toBeLessThanOrEqual(0.3);
    expect(returned.z).toBeCloseTo(elevatorDoor(1).z + 1.7);
    a.ws.close();
    b.ws.close();
  });

  it("rejects lobby floor changes at the former east-side elevator", async () => {
    const a = await openSocket(server, await checkIn("Old Lift"));
    try {
      const w = await a.next("welcome");
      const self = w.players.find((p) => p.id === w.selfId)!;
      const oldLift = elevatorZone(3);
      await walkTo(a, self, { x: 6, z: 5 });
      await walkTo(a, { x: 6, z: 5 }, { x: 6, z: -6 });
      await walkTo(a, { x: 6, z: -6 }, { x: oldLift.x - 1.5, z: oldLift.z });
      // Ensure the guest actually reached the former entrance before requesting a floor.
      await a.next("snap", (m) => m.p.some(([id, x, z]) => id === w.selfId && x > 10 && z < -9));
      a.send({ t: "floor", floor: 2 });
      const correction = await a.next("correct", (m) => m.x > 10 && m.z < -9);
      expect(correction.x).toBeGreaterThan(10);
      expect(a.messages.filter((m) => m.t === "welcome")).toHaveLength(1);
    } finally {
      a.ws.close();
    }
  });

  it("floor 2 receives a live peek of the lobby through the atrium", async () => {
    const a = await openSocket(server, await checkIn("Peeker"));
    const wa = await a.next("welcome");
    const b = await openSocket(server, await checkIn("Lobbyist"));
    const wb = await b.next("welcome");
    try {
      const self = wa.players.find((p) => p.id === wa.selfId) as { x: number; z: number };
      await walkTo(a, self, { x: -5.8, z: 5 });
      await walkTo(a, { x: -5.8, z: 5 }, { x: -5.8, z: -4.2 });
      await walkTo(a, { x: -5.8, z: -4.2 }, elevatorZone(1));
      a.send({ t: "floor", floor: 2 });
      await a.next("welcome", (m) => m.floor === 2, 3000);
      const peek = await a.next("peek", (m) => m.players.some((p) => p.id === wb.selfId));
      expect(peek.floor).toBe(1);
      expect(peek.players.find((p) => p.id === wb.selfId)?.look).toMatchObject(DEFAULT_LOOK);

      // Lobby movement reaches floor 2 as `b` rows on position snapshots.
      const bSelf = wb.players.find((p) => p.id === wb.selfId) as { x: number; z: number };
      b.send({ t: "move", x: bSelf.x + 0.4, z: bSelf.z, ry: 0, e: 0 });
      const snap = await a.next("snap", (m) => (m.b ?? []).some((r) => r[0] === wb.selfId));
      const row = (snap.b ?? []).find((r) => r[0] === wb.selfId) as [string, number, number, number];
      expect(row[1]).toBeCloseTo(bSelf.x + 0.4, 1);

      // Leaving the lobby removes the guest from the peek.
      b.ws.close();
      await a.next("peek", (m) => !m.players.some((p) => p.id === wb.selfId));
    } finally {
      a.ws.close();
      b.ws.close();
    }
  });

  it("closes sockets that keep sending garbage", async () => {
    const a = await openSocket(server, await checkIn("Spammer"));
    await a.next("welcome");
    for (let i = 0; i < 25; i++) a.send("not json");
    expect((await a.closed).code).toBe(4001);
  });
});
