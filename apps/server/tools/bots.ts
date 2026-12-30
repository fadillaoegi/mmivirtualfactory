/**
 * Simulated guests: they check in, ride the lift and stroll around like real visitors.
 *
 *   node --import tsx tools/bots.ts --guests 50 --seconds 30 [--url http://127.0.0.1:2690] [--floor 1] [--spread] [--chat] [--faces file.json]
 *
 * Reports how many got in, how long a step takes to reach another guest, and the data each guest
 * receives. Point it only at your own test server: it leaves guests named "Bot …" in the database.
 * Each bot uses its own address, so the server needs TRUST_PROXY=1 for more than 60 bots a minute.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { CHARACTERS, CHARACTER_IDS, CLIENT_MOVE_HZ, STROLL_SPEED, FLOOR_NUMBERS, elevatorZone, findPath, isFree, layoutFor, type FloorNumber, type ServerMessage, type Vec2 } from "@mmivf/shared";
import WebSocket from "ws";

const { values: args } = parseArgs({
  options: {
    guests: { type: "string", default: "20" },
    seconds: { type: "string", default: "30" },
    url: { type: "string", default: "http://127.0.0.1:2690" },
    origin: { type: "string", default: "http://localhost:5390" },
    floor: { type: "string", default: "1" },
    /** Over all four floors instead of one. */
    spread: { type: "boolean", default: false },
    chat: { type: "boolean", default: false },
    /** Stay within this many metres of "x,z". */
    near: { type: "string" },
    radius: { type: "string", default: "6" },
    /** JSON file with a list of scanned faces to hand out. */
    faces: { type: "string" },
  },
});
const faces = args.faces ? (JSON.parse(readFileSync(args.faces, "utf8")) as unknown[]) : [];
const guests = Number(args.guests);
const seconds = Number(args.seconds);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const near = args.near ? { x: Number(args.near.split(",")[0]), z: Number(args.near.split(",")[1]) } : null;

/** When each bot's position was sent, to time its arrival at the observer. */
const sentAt = new Map<string, number>();
const delays: number[] = [];
let bytes = 0;
let closed = 0;
let corrected = 0;
let stopping = false;
let counting = false;

class Bot {
  pos: Vec2 = { x: 0, z: 0 };
  floor: FloorNumber = 1;
  id = "";
  private epoch = 0;
  private ws!: WebSocket;
  private path: Vec2[] = [];
  constructor(private readonly n: number, readonly home: FloorNumber) {}

  async enter(): Promise<void> {
    const id = CHARACTER_IDS[(this.n + Math.floor(this.n / 4)) % CHARACTER_IDS.length]!;
    const ip = `10.9.${Math.floor(this.n / 250)}.${(this.n % 250) + 1}`;
    const res = await fetch(`${args.url}/api/me`, {
      method: "PUT",
      headers: { "content-type": "application/json", origin: args.origin!, "x-forwarded-for": ip },
      body: JSON.stringify({ name: `Bot ${this.n + 1}`, look: { ...CHARACTERS[id].look, character: id } }),
    });
    if (!res.ok) throw new Error(`check-in ${res.status}`);
    const cookie = res.headers.getSetCookie()[0]!.split(";")[0]!;
    if (faces.length > 0) {
      const sent = await fetch(`${args.url}/api/me/face`, { method: "PUT", headers: { "content-type": "application/json", origin: args.origin!, cookie }, body: JSON.stringify(faces[this.n % faces.length]) });
      if (!sent.ok) throw new Error(`face ${sent.status}`);
    }
    this.ws = new WebSocket(`${args.url!.replace(/^http/, "ws")}/ws`, { headers: { cookie, origin: args.origin! } });
    this.ws.on("message", (data) => this.onMessage(data.toString()));
    this.ws.on("close", () => {
      if (!stopping) closed += 1;
    });
    await new Promise<void>((ok, no) => {
      this.ws.on("open", ok);
      this.ws.on("error", no);
      this.ws.on("unexpected-response", (_q, r) => no(new Error(`upgrade ${r.statusCode}`)));
    });
  }

  private onMessage(raw: string): void {
    if (counting) bytes += raw.length;
    const m = JSON.parse(raw) as ServerMessage;
    if (m.t === "welcome") {
      this.id = m.selfId;
      this.floor = m.floor;
      this.epoch = m.epoch;
      this.path = [];
      const me = m.players.find((p) => p.id === m.selfId)!;
      this.pos = { x: me.x, z: me.z };
    } else if (m.t === "correct") {
      if (counting) corrected += 1;
      this.pos = { x: m.x, z: m.z };
      this.path = [];
    } else if (m.t === "snap" && this.n === 0 && counting) {
      const now = performance.now();
      for (const [id] of m.p) {
        const t = sentAt.get(id);
        if (t !== undefined && id !== this.id) delays.push(now - t);
        sentAt.delete(id);
      }
    }
  }

  private target(): Vec2 {
    if (this.floor !== this.home) return elevatorZone(this.floor);
    const layout = layoutFor(this.floor, false);
    const at = near ?? { x: 0, z: 0 };
    const r = near ? Number(args.radius) : 16;
    for (;;) {
      const p = { x: at.x + (Math.random() * 2 - 1) * r, z: at.z + (Math.random() * 2 - 1) * (near ? r : 10.5) };
      if (isFree(p, layout) && findPath(layout, this.pos, p)) return p;
    }
  }

  async live(): Promise<void> {
    const dt = 1 / CLIENT_MOVE_HZ;
    let rest = Math.random() * 40;
    await sleep(Math.random() * 1000 * dt);
    while (!stopping) {
      if (rest > 0 && this.floor === this.home) rest -= 1;
      else if (this.path.length === 0) {
        const lift = this.floor !== this.home;
        const goal = this.target();
        if (lift && Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 0.3) {
          this.ws.send(JSON.stringify({ t: "floor", floor: this.home }));
          await sleep(300);
        } else this.path = findPath(layoutFor(this.floor, false), this.pos, goal) ?? [];
      } else {
        const next = this.path[0]!;
        const dx = next.x - this.pos.x;
        const dz = next.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, (this.floor === this.home ? STROLL_SPEED : 4) * dt);
        if (d > 1e-6) this.pos = { x: this.pos.x + (dx / d) * step, z: this.pos.z + (dz / d) * step };
        if (d <= step + 1e-6) {
          this.path.shift();
          if (this.path.length === 0) rest = Math.random() * 120;
        }
        if (!sentAt.has(this.id)) sentAt.set(this.id, performance.now());
        this.ws.send(JSON.stringify({ t: "move", x: this.pos.x, z: this.pos.z, ry: Math.atan2(dx, dz), e: this.epoch }));
      }
      if (args.chat && Math.random() < dt / 20) this.ws.send(JSON.stringify({ t: "chat", text: `Halo dari bot ${this.n + 1}` }));
      await sleep(1000 * dt);
    }
    this.ws.close();
  }
}

const bots = Array.from({ length: guests }, (_, n) => new Bot(n, args.spread ? FLOOR_NUMBERS[n % 4]! : (Number(args.floor) as FloorNumber)));
const failures = new Map<string, number>();
const started = performance.now();
const inside: Bot[] = [];
await Promise.all(
  bots.map(async (b, i) => {
    await sleep(i * 25);
    try {
      await b.enter();
      inside.push(b);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      failures.set(why, (failures.get(why) ?? 0) + 1);
    }
  }),
);
console.log(`${inside.length}/${guests} guests in after ${((performance.now() - started) / 1000).toFixed(1)} s`, Object.fromEntries(failures));
const lives = inside.map((b) => b.live());
// Measure once everyone had time to reach their floor.
const settle = Math.min(8, seconds / 3);
await sleep(settle * 1000);
sentAt.clear();
counting = true;
await sleep((seconds - settle) * 1000);
counting = false;
stopping = true;
await Promise.all(lives);
delays.sort((a, b) => a - b);
const at = (q: number) => (delays.length ? `${Math.round(delays[Math.min(delays.length - 1, Math.floor(delays.length * q))]!)} ms` : "-");
console.log("guests per floor:", FLOOR_NUMBERS.map((f) => inside.filter((b) => b.floor === f).length).join(" / "), `; arrived ${inside.filter((b) => b.floor === b.home).length}/${inside.length}`);
console.log(`step seen by another guest: median ${at(0.5)}, 95% within ${at(0.95)}, slowest ${at(1)} (${delays.length} samples)`);
console.log(`received per guest: ${((bytes / inside.length / (seconds - settle)) * 8 / 1000).toFixed(0)} kbit/s; dropped connections ${closed}; corrections ${corrected}`);
