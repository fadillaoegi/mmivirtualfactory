import { randomBytes } from "node:crypto";
import {
  CHAT_BURST,
  CHAT_HISTORY,
  CHAT_REFILL_SECONDS,
  CloseCode,
  ELEVATOR_ZONE_RADIUS,
  FLOOR_LAYOUTS,
  OWNER_TABLE_ID,
  inOwnerRoom,
  layoutFor,
  FLOOR_NUMBERS,
  elevatorArrival,
  elevatorZone,
  findSeat,
  standSpot,
  constrainToWorld,
  SEAT_REACH,
  initialMoveState,
  normalizeAngle,
  parseClientMessage,
  resolveMove,
  validateChat,
  l,
  type ChatMessage,
  type FloorNumber,
  type MoveState,
  type PeekPlayer,
  type Profile,
  type PublicPlayer,
  type ServerMessage,
  type StaffGuest,
  type SnapshotRow,
  type Vec2,
  type SeatRef,
  type CallState,
  type PresentMode,
  type PresentRequest,
  type PresentationView,
  type VoiceSignalData,
  SLIDES_MAX_BYTES,
} from "@mmivf/shared";
import type { RawData, WebSocket } from "ws";
import { Moderation } from "../moderation";

export interface HubOptions {
  snapshotHz: number;
  maxConnectionsPerGuest: number;
  maxConnections: number;
  /** Token bucket for inbound messages per connection. */
  messagesPerSecond: number;
  messageBurst: number;
  /** Invalid frames tolerated before the socket is closed. */
  maxInvalidMessages: number;
  heartbeatMs: number;
  /** Chat token bucket per guest (shared by all of that guest's tabs). */
  chatBurst: number;
  chatRefillSeconds: number;
  /** Disconnect clients whose send buffer grows beyond this (slow consumers). */
  maxBufferedBytes: number;
  /** How close to the elevator a guest must stand to change floors (server-side reach). */
  elevatorReach: number;
  /** Wall clock for chat timestamps. */
  clock: () => number;
  /** Monotonic clock for movement and rate limits (ms). */
  now: () => number;
  /** Staff actions, for the server log. */
  audit: (action: string, detail: Record<string, unknown>) => void;
}

export const DEFAULT_HUB_OPTIONS: HubOptions = {
  snapshotHz: 15,
  maxConnectionsPerGuest: 3,
  maxConnections: 300,
  messagesPerSecond: 40,
  messageBurst: 60,
  maxInvalidMessages: 20,
  heartbeatMs: 15_000,
  chatBurst: CHAT_BURST,
  chatRefillSeconds: CHAT_REFILL_SECONDS,
  maxBufferedBytes: 1_000_000,
  elevatorReach: ELEVATOR_ZONE_RADIUS + 1.2,
  clock: () => Date.now(),
  now: () => performance.now(),
  audit: () => undefined,
};

export type AdmitResult = { ok: true } | { ok: false; status: 403 | 429 | 503 };

/**
 * Cross-floor visibility: floor 2's atrium void overlooks the lobby, so floor-2 clients
 * receive a live "peek" of floor 1 (roster + positions) rendered in the lobby diorama.
 */
const PEEK_WATCHES: Partial<Record<FloorNumber, FloorNumber>> = { 2: 1 };
const PEEK_WATCHED_BY: Partial<Record<FloorNumber, FloorNumber>> = { 1: 2 };

interface Connection {
  ws: WebSocket;
  publicId: string;
  guestId: string;
  profile: Profile;
  floor: FloorNumber;
  epoch: number;
  move: MoveState;
  ry: number;
  lastMoveAt: number;
  dirty: boolean;
  tokens: number;
  tokensAt: number;
  invalid: number;
  alive: boolean;
  seat: SeatRef | null;
  /** May enter the owner's room. Fixed for the connection, so an expiring grant never locks someone in. */
  ownerAccess: boolean;
  /** Order in which guests sat down; the lowest at a table is its host. */
  seatedAt: number;
  media: { mic: boolean; cam: string | null; screen: string | null };
}

/** One presentation per table meeting (key `${floor}#${table}`). */
interface Presentation {
  presenter: Connection;
  mode: PresentMode;
  page: number;
  pages: number | null;
  /** PDF slides in memory only; deleted with the presentation. */
  file: { token: string; data: Buffer } | null;
}

export type SlidesUpload = { ok: true } | { ok: false; status: 403 | 415; error: string; message: ReturnType<typeof l> };

/** A chat line with its author, who may have had several connection ids. */
interface ChatEntry {
  guestId: string;
  msg: ChatMessage;
}

interface ChatBucket {
  tokens: number;
  at: number;
}

/**
 * Realtime presence for the four floors. Each floor is its own channel: guests only receive the
 * movement and chat of the floor they are on. The server owns positions (validated with the shared
 * movement rules) and floor changes (only from the elevator).
 */
export class PresenceHub {
  private readonly opts: HubOptions;
  private readonly conns = new Map<WebSocket, Connection>();
  private readonly chat = new Map<FloorNumber, ChatEntry[]>(FLOOR_NUMBERS.map((f) => [f, []]));
  private readonly chatBuckets = new Map<string, ChatBucket>();
  private snapshotTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private chatSeq = 0;
  private seatSeq = 0;
  private readonly presentations = new Map<string, Presentation>();
  /** Guests asking to present, per table meeting. */
  private readonly presentRequests = new Map<string, Map<Connection, PresentMode>>();

  constructor(
    options: Partial<HubOptions> = {},
    private readonly moderation: Moderation = new Moderation(),
  ) {
    this.opts = { ...DEFAULT_HUB_OPTIONS, ...options };
  }

  start(): void {
    this.snapshotTimer ??= setInterval(() => this.flushSnapshots(), 1000 / this.opts.snapshotHz);
    this.heartbeatTimer ??= setInterval(() => this.heartbeat(), this.opts.heartbeatMs);
  }

  stop(): void {
    if (this.snapshotTimer) clearInterval(this.snapshotTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.snapshotTimer = null;
    this.heartbeatTimer = null;
    for (const c of this.conns.keys()) c.close(1001, "server shutting down");
    this.conns.clear();
    this.presentations.clear();
    this.presentRequests.clear();
  }

  get size(): number {
    return this.conns.size;
  }

  canAdmit(guestId: string): AdmitResult {
    if (this.moderation.isRemoved(guestId)) return { ok: false, status: 403 };
    if (this.conns.size >= this.opts.maxConnections) return { ok: false, status: 503 };
    let mine = 0;
    for (const c of this.conns.values()) if (c.guestId === guestId) mine += 1;
    return mine >= this.opts.maxConnectionsPerGuest ? { ok: false, status: 429 } : { ok: true };
  }

  attach(ws: WebSocket, guestId: string, profile: Profile): void {
    const now = this.opts.now();
    const floor: FloorNumber = 1;
    const conn: Connection = {
      ws,
      publicId: randomBytes(9).toString("base64url"),
      guestId,
      profile,
      floor,
      epoch: 0,
      move: initialMoveState(FLOOR_LAYOUTS[floor].spawn()),
      ry: Math.PI,
      lastMoveAt: now,
      dirty: false,
      tokens: this.opts.messageBurst,
      tokensAt: now,
      invalid: 0,
      alive: true,
      ownerAccess: this.moderation.hasOwnerAccess(guestId),
      seat: null,
      seatedAt: 0,
      media: { mic: false, cam: null, screen: null },
    };
    this.conns.set(ws, conn);
    ws.on("pong", () => {
      conn.alive = true;
    });
    ws.on("message", (data: RawData, isBinary: boolean) => this.onMessage(conn, data, isBinary));
    ws.on("close", () => this.detach(conn));
    ws.on("error", () => ws.terminate());
    this.welcome(conn);
    this.sendAccess(conn);
    this.broadcast(conn.floor, { t: "join", player: this.toPublic(conn) }, conn);
    this.broadcastCounts();
    this.refreshPeek(conn.floor);
  }

  /** A guest changed name or look: update every tab they have open. */
  updateProfile(guestId: string, profile: Profile): void {
    for (const c of this.conns.values()) {
      if (c.guestId !== guestId) continue;
      c.profile = profile;
      this.broadcast(c.floor, { t: "profile", id: c.publicId, name: profile.name, look: profile.look });
      if (c.seat) this.sendCall(c.floor, c.seat.table);
      this.refreshPeek(c.floor);
    }
    this.sendStaffGuests();
  }

  /** A guest entered a correct PIN: apply it to every tab they have open. */
  refreshAccess(guestId: string): void {
    for (const c of this.conns.values()) {
      if (c.guestId !== guestId) continue;
      c.ownerAccess = this.moderation.hasOwnerAccess(guestId);
      this.sendAccess(c);
    }
    this.sendStaffGuests();
  }

  // ------------------------------------------------------------------ internals

  private sendAccess(conn: Connection): void {
    this.send(conn, { t: "access", owner: conn.ownerAccess, staff: this.moderation.isStaff(conn.guestId) });
  }

  /** Everyone in the building, for the staff panels. */
  private sendStaffGuests(): void {
    const staff = [...this.conns.values()].filter((c) => this.moderation.isStaff(c.guestId));
    if (staff.length === 0) return;
    const guests: StaffGuest[] = [...this.conns.values()].map((c) => ({
      id: c.publicId,
      name: c.profile.name,
      floor: c.floor,
      muted: this.moderation.isMuted(c.guestId),
      staff: this.moderation.isStaff(c.guestId),
    }));
    const frame = JSON.stringify({ t: "staff_guests", guests } satisfies ServerMessage);
    for (const c of staff) this.sendRaw(c, frame);
  }

  /** The guest a staff member wants to act on, or null after telling them why not. */
  private staffTarget(conn: Connection, id: string): Connection | null {
    if (!this.moderation.isStaff(conn.guestId)) {
      // Staff mode may just have expired; tell the panel to close.
      this.sendAccess(conn);
      this.invalid(conn);
      return null;
    }
    const target = [...this.conns.values()].find((c) => c.publicId === id);
    if (!target) {
      this.sendStaffGuests();
      return null;
    }
    if (this.moderation.isStaff(target.guestId)) {
      this.send(conn, { t: "error", code: "staff", message: l("Sesama pengelola tidak bisa dibisukan atau dikeluarkan.", "Fellow staff can't be muted or removed.") });
      return null;
    }
    return target;
  }

  /** Muting stops floor and meeting chat and takes down what the guest wrote on any floor. */
  private staffMute(conn: Connection, id: string, on: boolean): void {
    const target = this.staffTarget(conn, id);
    if (!target) return;
    this.moderation.setMuted(target.guestId, on);
    this.opts.audit(on ? "mute" : "unmute", { by: conn.guestId, guest: target.guestId, name: target.profile.name });
    if (on) this.takeDownChat(target.guestId);
    const message = on
      ? l("Pengelola membisukan chat Anda.", "Staff muted your chat.")
      : l("Anda bisa memakai chat lagi.", "You can use the chat again.");
    for (const c of this.conns.values()) if (c.guestId === target.guestId) this.send(c, { t: "error", code: "muted", message });
    this.sendStaffGuests();
  }

  /** Ends a guest's visit in every tab; they can not come back for a while. */
  private staffRemove(conn: Connection, id: string): void {
    const target = this.staffTarget(conn, id);
    if (!target) return;
    this.moderation.remove(target.guestId);
    this.opts.audit("remove", { by: conn.guestId, guest: target.guestId, name: target.profile.name });
    this.takeDownChat(target.guestId);
    this.disconnect(target.guestId, CloseCode.Removed, "removed by staff");
  }

  /** A guest deleted their data: their chat lines and every open tab go too. */
  forget(guestId: string): void {
    this.takeDownChat(guestId);
    this.chatBuckets.delete(guestId);
    this.disconnect(guestId, CloseCode.Forgotten, "profile deleted");
  }

  private disconnect(guestId: string, code: number, reason: string): void {
    for (const c of [...this.conns.values()]) {
      if (c.guestId !== guestId) continue;
      // Leave the world now rather than when the browser answers the close.
      this.detach(c);
      c.ws.close(code, reason);
    }
  }

  private takeDownChat(guestId: string): void {
    for (const [floor, history] of this.chat) {
      const ids = history.filter((e) => e.guestId === guestId).map((e) => e.msg.id);
      if (ids.length === 0) continue;
      this.chat.set(floor, history.filter((e) => e.guestId !== guestId));
      this.broadcast(floor, { t: "chat_removed", ids });
    }
  }

  /** Tells a muted guest why nothing was sent. */
  private refuseMuted(conn: Connection): boolean {
    if (!this.moderation.isMuted(conn.guestId)) return false;
    this.send(conn, { t: "error", code: "muted", message: l("Chat Anda sedang dibisukan pengelola.", "Staff have muted your chat.") });
    return true;
  }

  private detach(conn: Connection): void {
    if (!this.conns.delete(conn.ws)) return;
    if (conn.seat) {
      this.leavePresentations(conn, conn.floor, conn.seat.table);
      this.sendCall(conn.floor, conn.seat.table);
      this.sendRequests(conn.floor, conn.seat.table);
    }
    this.broadcast(conn.floor, { t: "leave", id: conn.publicId });
    this.broadcastCounts();
    this.refreshPeek(conn.floor);
  }

  private welcome(conn: Connection): void {
    const players: PublicPlayer[] = [];
    for (const c of this.conns.values()) if (c.floor === conn.floor) players.push(this.toPublic(c));
    this.send(conn, {
      t: "welcome",
      selfId: conn.publicId,
      epoch: conn.epoch,
      floor: conn.floor,
      players,
      chat: (this.chat.get(conn.floor) ?? []).map((e) => e.msg),
      counts: this.counts(),
    });
    const watched = PEEK_WATCHES[conn.floor];
    if (watched) this.send(conn, { t: "peek", floor: watched, players: this.peekRoster(watched) });
  }

  private changeFloor(conn: Connection, floor: FloorNumber): void {
    if (floor === conn.floor) return;
    if (conn.seat) return this.seatError(conn, l("Berdiri dulu sebelum naik lift.", "Stand up before using the elevator."));
    const elevator = elevatorZone(conn.floor);
    if (Math.hypot(conn.move.pos.x - elevator.x, conn.move.pos.z - elevator.z) > this.opts.elevatorReach) {
      // Not at the elevator: put the client back where the server has it.
      this.send(conn, { t: "correct", x: conn.move.pos.x, z: conn.move.pos.z });
      return;
    }
    const from = conn.floor;
    this.broadcast(conn.floor, { t: "leave", id: conn.publicId }, conn);
    conn.floor = floor;
    conn.epoch += 1;
    const arrive: Vec2 = elevatorArrival(floor);
    conn.move = initialMoveState(arrive);
    conn.ry = 0;
    conn.lastMoveAt = this.opts.now();
    conn.dirty = false;
    this.welcome(conn);
    this.broadcast(floor, { t: "join", player: this.toPublic(conn) }, conn);
    this.broadcastCounts();
    this.refreshPeek(from);
    this.refreshPeek(floor);
  }

  private onMessage(conn: Connection, data: RawData, isBinary: boolean): void {
    // Frames still in flight from a guest who was just removed.
    if (!this.conns.has(conn.ws)) return;
    if (!this.takeToken(conn)) {
      conn.ws.close(CloseCode.RateLimited, "rate limited");
      return;
    }
    if (isBinary) return this.invalid(conn);
    const parsed = parseClientMessage(data.toString());
    if (!parsed.ok) return this.invalid(conn);
    const msg = parsed.msg;
    switch (msg.t) {
      case "move": {
        if (conn.seat) return;
        if (msg.e !== undefined && msg.e !== conn.epoch) return; // stale move from the previous floor
        const now = this.opts.now();
        const result = resolveMove(conn.move, { x: msg.x, z: msg.z }, (now - conn.lastMoveAt) / 1000, layoutFor(conn.floor, conn.ownerAccess));
        if (!conn.ownerAccess && inOwnerRoom(conn.floor, result.pos)) {
          // One long step could jump over the door or a wall; normal walking never gets here.
          conn.lastMoveAt = now;
          this.send(conn, { t: "correct", x: conn.move.pos.x, z: conn.move.pos.z });
          return;
        }
        conn.move = { pos: result.pos, budget: result.budget };
        conn.lastMoveAt = now;
        conn.ry = normalizeAngle(msg.ry);
        conn.dirty = true;
        // Only correct big disagreements; small ones are normal network jitter.
        if (result.corrected && Math.hypot(result.pos.x - msg.x, result.pos.z - msg.z) > 0.75) {
          this.send(conn, { t: "correct", x: result.pos.x, z: result.pos.z });
        }
        return;
      }
      case "chat":
        return this.onChat(conn, msg.text);
      case "call_chat":
        return this.onCallChat(conn, msg.text);
      case "floor":
        return this.changeFloor(conn, msg.floor as FloorNumber);
      case "sit":
        return this.sit(conn, { table: msg.table, seat: msg.seat });
      case "stand":
        return this.stand(conn);
      case "media":
        return this.setMedia(conn, msg.mic, msg.cam, msg.screen);
      case "signal":
        return this.relaySignal(conn, msg.to, msg.data);
      case "present_request":
        return this.presentRequest(conn, msg.mode);
      case "present_decide":
        return this.presentDecide(conn, msg.id, msg.allow);
      case "present_stop":
        return this.presentStop(conn);
      case "present_page":
        return this.presentPage(conn, msg.page, msg.pages);
      case "staff_mute":
        return this.staffMute(conn, msg.id, msg.on);
      case "staff_remove":
        return this.staffRemove(conn, msg.id);
    }
  }

  private seatError(conn: Connection, message: ReturnType<typeof l>): void {
    this.send(conn, { t: "error", code: "seat_denied", message });
  }

  private sit(conn: Connection, ref: SeatRef): void {
    const found = findSeat(conn.floor, ref);
    if (!found) return this.seatError(conn, l("Kursi tidak ditemukan di lantai ini.", "This chair is not on this floor."));
    if (conn.seat) {
      if (conn.seat.table === ref.table && conn.seat.seat === ref.seat) return;
      return this.seatError(conn, l("Berdiri dulu untuk pindah kursi.", "Stand up before changing chairs."));
    }
    // Checked on its own: the chairs are within reach through the room's wall.
    if (conn.floor === 2 && ref.table === OWNER_TABLE_ID && !conn.ownerAccess) {
      return this.seatError(conn, l("Ruang owner terkunci.", "The owner's room is locked."));
    }
    if (Math.hypot(conn.move.pos.x - found.seat.x, conn.move.pos.z - found.seat.z) > SEAT_REACH) {
      return this.seatError(conn, l("Dekati kursinya dulu.", "Walk up to the chair first."));
    }
    for (const c of this.conns.values()) {
      if (c.floor === conn.floor && c.seat?.table === ref.table && c.seat.seat === ref.seat) {
        return this.seatError(conn, l("Kursi ini sudah ditempati.", "Someone is already sitting here."));
      }
    }
    conn.seat = ref;
    conn.seatedAt = ++this.seatSeq;
    conn.move = initialMoveState({ x: found.seat.x, z: found.seat.z });
    conn.ry = found.seat.ry;
    conn.lastMoveAt = this.opts.now();
    // The seat broadcast tells this floor; dirty keeps the peeked position fresh for floor 2.
    conn.dirty = true;
    this.broadcastSeat(conn);
    this.sendCall(conn.floor, ref.table);
    // A table's presentation belongs to its meeting: it arrives when you sit.
    this.send(conn, { t: "presentation", p: this.presentationView(conn.floor, ref.table) });
    this.sendRequests(conn.floor, ref.table);
  }

  private stand(conn: Connection): void {
    const old = conn.seat;
    if (!old) return;
    const found = findSeat(conn.floor, old);
    this.leavePresentations(conn, conn.floor, old.table);
    conn.seat = null;
    conn.media = { mic: false, cam: null, screen: null };
    if (found) conn.move = initialMoveState(constrainToWorld(standSpot(found.table, found.seat), FLOOR_LAYOUTS[conn.floor]));
    conn.lastMoveAt = this.opts.now();
    conn.dirty = true;
    this.broadcastSeat(conn);
    this.send(conn, { t: "call", call: null });
    this.send(conn, { t: "presentation", p: null });
    this.send(conn, { t: "present_requests", requests: [] });
    this.sendCall(conn.floor, old.table);
    // The host may have changed: the next one now sees the pending requests.
    this.sendRequests(conn.floor, old.table);
  }

  private broadcastSeat(conn: Connection): void {
    this.broadcast(conn.floor, { t: "seat", id: conn.publicId, seat: conn.seat, ...conn.move.pos, ry: conn.ry });
  }

  private callMembers(floor: FloorNumber, table: string): Connection[] {
    return [...this.conns.values()].filter((c) => c.floor === floor && c.seat?.table === table);
  }

  private sendCall(floor: FloorNumber, table: string): void {
    const members = this.callMembers(floor, table);
    const host = this.hostOf(floor, table);
    const call: CallState = {
      floor,
      table,
      host: host?.publicId ?? null,
      members: members.map((c) => ({ id: c.publicId, name: c.profile.name, seat: c.seat!.seat, ...c.media })),
    };
    const frame = JSON.stringify({ t: "call", call } satisfies ServerMessage);
    for (const c of members) this.sendRaw(c, frame);
  }

  /** Mic on/off and stream ids. Only the approved screen presenter of the table may share a screen. */
  private setMedia(conn: Connection, mic: boolean, cam: string | null, screen: string | null): void {
    if (!conn.seat) return;
    if (screen) {
      const p = this.presentations.get(this.meetingKey(conn.floor, conn.seat.table));
      if (!p || p.presenter !== conn || p.mode !== "screen") {
        this.send(conn, {
          t: "error",
          code: "screen_busy",
          message: p
            ? l(`${p.presenter.profile.name} sedang presentasi. Tunggu sampai selesai.`, `${p.presenter.profile.name} is presenting. Wait until they finish.`)
            : l("Pilih Presentasi dulu untuk berbagi layar.", "Choose Present first to share your screen."),
        });
        screen = null;
      }
    }
    conn.media = { mic, cam, screen };
    this.sendCall(conn.floor, conn.seat.table);
  }

  // ------------------------------------------------------------------ presentations

  private meetingKey(floor: FloorNumber, table: string): string {
    return `${floor}#${table}`;
  }

  /** The member seated longest at the table. */
  private hostOf(floor: FloorNumber, table: string): Connection | null {
    let host: Connection | null = null;
    for (const c of this.callMembers(floor, table)) if (!host || c.seatedAt < host.seatedAt) host = c;
    return host;
  }

  private isHost(conn: Connection): boolean {
    return conn.seat !== null && this.hostOf(conn.floor, conn.seat.table) === conn;
  }

  private notice(conn: Connection, message: ReturnType<typeof l>): void {
    this.send(conn, { t: "error", code: "present", message });
  }

  private presentationView(floor: FloorNumber, table: string): PresentationView | null {
    const p = this.presentations.get(this.meetingKey(floor, table));
    if (!p) return null;
    return { presenter: p.presenter.publicId, name: p.presenter.profile.name, mode: p.mode, page: p.page, pages: p.pages, file: p.file?.token ?? null };
  }

  /** Presentation state goes to the table's meeting only: the guests seated there. */
  private broadcastPresentation(floor: FloorNumber, table: string): void {
    const frame = JSON.stringify({ t: "presentation", p: this.presentationView(floor, table) } satisfies ServerMessage);
    for (const c of this.callMembers(floor, table)) this.sendRaw(c, frame);
  }

  /** Requests to present, for the table's host (everyone else gets an empty list). */
  private sendRequests(floor: FloorNumber, table: string): void {
    const pending = this.presentRequests.get(this.meetingKey(floor, table));
    const host = this.hostOf(floor, table);
    // A requester who became host meanwhile can simply present; their own request is not listed.
    const requests: PresentRequest[] = [...(pending ?? new Map<Connection, PresentMode>()).entries()]
      .filter(([c]) => c !== host)
      .map(([c, mode]) => ({ id: c.publicId, name: c.profile.name, mode }));
    for (const c of this.callMembers(floor, table)) this.send(c, { t: "present_requests", requests: c === host ? requests : [] });
  }

  private presentRequest(conn: Connection, mode: PresentMode): void {
    // Not invalid: a click can race the server's seat update.
    if (!conn.seat) return this.notice(conn, l("Duduk di meja dulu untuk ikut meeting.", "Sit at a table to join its meeting first."));
    const { floor } = conn;
    const { table } = conn.seat;
    const key = this.meetingKey(floor, table);
    const current = this.presentations.get(key);
    if (current) {
      if (current.presenter !== conn) {
        this.notice(conn, l(`${current.presenter.profile.name} sedang presentasi.`, `${current.presenter.profile.name} is presenting right now.`));
      }
      return;
    }
    if (this.isHost(conn)) return this.startPresentation(conn, mode);
    let requests = this.presentRequests.get(key);
    if (!requests) {
      requests = new Map();
      this.presentRequests.set(key, requests);
    }
    requests.set(conn, mode);
    this.notice(conn, l("Permintaan presentasi dikirim ke host meja. Tunggu persetujuannya.", "Asked the table's host to let you present. Wait for a yes."));
    this.sendRequests(floor, table);
  }

  private presentDecide(conn: Connection, id: string, allow: boolean): void {
    if (!conn.seat) return;
    if (!this.isHost(conn)) return this.invalid(conn);
    const { floor } = conn;
    const { table } = conn.seat;
    const key = this.meetingKey(floor, table);
    const requests = this.presentRequests.get(key);
    const entry = [...(requests?.entries() ?? [])].find(([c]) => c.publicId === id);
    if (!entry || !requests) return;
    const [requester, mode] = entry;
    if (allow && this.presentations.has(key)) {
      return this.notice(conn, l("Hentikan presentasi yang sedang berjalan dulu.", "Stop the current presentation first."));
    }
    requests.delete(requester);
    if (requests.size === 0) this.presentRequests.delete(key);
    this.sendRequests(floor, table);
    if (!allow) return this.notice(requester, l("Host bilang nanti dulu.", "The host said not now."));
    // Standing up drops a request, so this only guards against a race.
    if (requester.seat?.table !== table || requester.floor !== floor) return;
    this.notice(requester, l("Host mengizinkan: kamu sedang presentasi!", "The host said yes: you are presenting!"));
    this.startPresentation(requester, mode);
  }

  private startPresentation(conn: Connection, mode: PresentMode): void {
    if (!conn.seat) return;
    const { floor } = conn;
    const { table } = conn.seat;
    const key = this.meetingKey(floor, table);
    this.presentRequests.get(key)?.delete(conn);
    this.presentations.set(key, { presenter: conn, mode, page: 1, pages: null, file: null });
    this.broadcastPresentation(floor, table);
    this.sendRequests(floor, table);
  }

  /** Ends the table's presentation: the screen share stops being announced and the slides are deleted. */
  private endPresentation(floor: FloorNumber, table: string): void {
    const key = this.meetingKey(floor, table);
    const p = this.presentations.get(key);
    if (!p) return;
    this.presentations.delete(key);
    if (p.presenter.media.screen !== null) {
      p.presenter.media = { ...p.presenter.media, screen: null };
      this.sendCall(floor, table);
    }
    this.broadcastPresentation(floor, table);
  }

  private presentStop(conn: Connection): void {
    if (!conn.seat) return;
    const p = this.presentations.get(this.meetingKey(conn.floor, conn.seat.table));
    if (!p) return;
    if (p.presenter !== conn && !this.isHost(conn)) return this.invalid(conn);
    this.endPresentation(conn.floor, conn.seat.table);
  }

  private presentPage(conn: Connection, page: number, pages: number): void {
    if (!conn.seat) return;
    const p = this.presentations.get(this.meetingKey(conn.floor, conn.seat.table));
    if (!p || p.presenter !== conn || p.mode !== "pdf" || !p.file) return;
    p.pages = pages;
    p.page = Math.min(page, pages);
    this.broadcastPresentation(conn.floor, conn.seat.table);
  }

  /** A guest left a table: drop its request and end its presentation. */
  private leavePresentations(conn: Connection, floor: FloorNumber, table: string): void {
    const key = this.meetingKey(floor, table);
    const requests = this.presentRequests.get(key);
    if (requests?.delete(conn) && requests.size === 0) this.presentRequests.delete(key);
    if (this.presentations.get(key)?.presenter === conn) this.endPresentation(floor, table);
  }

  /** The approved PDF presenter uploads the slides (POST /api/tables/:floor/:table/slides). */
  acceptSlides(guestId: string, floor: FloorNumber, table: string, data: Buffer): SlidesUpload {
    const p = this.presentations.get(this.meetingKey(floor, table));
    if (!p || p.presenter.guestId !== guestId || p.mode !== "pdf") {
      return { ok: false, status: 403, error: "not_presenter", message: l("Hanya presenter yang disetujui yang bisa menampilkan slide.", "Only the approved presenter can show slides.") };
    }
    if (data.length === 0 || data.length > SLIDES_MAX_BYTES) {
      return { ok: false, status: 415, error: "bad_file", message: l("Slide harus PDF maksimal 10 MB.", "Slides must be a PDF of at most 10 MB.") };
    }
    if (data.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return { ok: false, status: 415, error: "not_pdf", message: l("File itu bukan PDF.", "That file is not a PDF.") };
    }
    p.file = { token: randomBytes(18).toString("base64url"), data };
    p.page = 1;
    p.pages = null;
    this.broadcastPresentation(floor, table);
    return { ok: true };
  }

  /** The slides, only for a guest seated at that table right now. */
  slidesFor(guestId: string, floor: FloorNumber, table: string, token: string): Buffer | null {
    const p = this.presentations.get(this.meetingKey(floor, table));
    if (!p?.file || p.file.token !== token) return null;
    const seated = this.callMembers(floor, table).some((c) => c.guestId === guestId);
    return seated ? p.file.data : null;
  }

  private relaySignal(conn: Connection, to: string, data: VoiceSignalData): void {
    if (!conn.seat || to === conn.publicId) return;
    const target = this.callMembers(conn.floor, conn.seat.table).find((c) => c.publicId === to);
    if (target) this.send(target, { t: "signal", from: conn.publicId, data });
  }

  /** Shared per-guest chat bucket (floor chat and meeting chat draw from the same tokens). */
  private takeChatToken(conn: Connection): boolean {
    const now = this.opts.now();
    const bucket = this.chatBuckets.get(conn.guestId) ?? { tokens: this.opts.chatBurst, at: now };
    bucket.tokens = Math.min(this.opts.chatBurst, bucket.tokens + (now - bucket.at) / 1000 / this.opts.chatRefillSeconds);
    bucket.at = now;
    this.chatBuckets.set(conn.guestId, bucket);
    if (bucket.tokens < 1) {
      this.send(conn, { t: "error", code: "chat_rate_limited", message: l("Pelan-pelan ya, tunggu sebentar sebelum kirim lagi.", "Slow down a moment before sending again.") });
      return false;
    }
    bucket.tokens -= 1;
    return true;
  }

  /**
   * Meeting chat (Zoom's default): only the members of the sender's table call receive it. It is
   * never broadcast to the floor, never a speech bubble and never stored — you see what is said
   * while you are in the meeting.
   */
  private onCallChat(conn: Connection, raw: string): void {
    if (!conn.seat) {
      // A click can race standing up: tell the guest, nothing is delivered.
      this.send(conn, { t: "error", code: "call_chat", message: l("Duduk di meja meeting dulu untuk memakai chat meeting.", "Sit at a meeting table to use the meeting chat.") });
      return;
    }
    if (this.refuseMuted(conn)) return;
    const text = validateChat(raw);
    if (!text.ok) {
      this.send(conn, { t: "error", code: "chat_invalid", message: text.message });
      return;
    }
    if (!this.takeChatToken(conn)) return;
    const msg: ChatMessage = { id: String(++this.chatSeq), from: conn.publicId, name: conn.profile.name, text: text.value, at: this.opts.clock() };
    const frame = JSON.stringify({ t: "call_chat", msg } satisfies ServerMessage);
    for (const c of this.callMembers(conn.floor, conn.seat.table)) this.sendRaw(c, frame);
  }

  private onChat(conn: Connection, raw: string): void {
    if (this.refuseMuted(conn)) return;
    const text = validateChat(raw);
    if (!text.ok) {
      this.send(conn, { t: "error", code: "chat_invalid", message: text.message });
      return;
    }
    if (!this.takeChatToken(conn)) return;
    const msg: ChatMessage = { id: String(++this.chatSeq), from: conn.publicId, name: conn.profile.name, text: text.value, at: this.opts.clock() };
    const history = this.chat.get(conn.floor) as ChatEntry[];
    history.push({ guestId: conn.guestId, msg });
    if (history.length > CHAT_HISTORY) history.splice(0, history.length - CHAT_HISTORY);
    this.broadcast(conn.floor, { t: "chat", msg });
  }

  private takeToken(conn: Connection): boolean {
    const now = this.opts.now();
    conn.tokens = Math.min(this.opts.messageBurst, conn.tokens + ((now - conn.tokensAt) / 1000) * this.opts.messagesPerSecond);
    conn.tokensAt = now;
    if (conn.tokens < 1) return false;
    conn.tokens -= 1;
    return true;
  }

  private invalid(conn: Connection): void {
    conn.invalid += 1;
    if (conn.invalid >= this.opts.maxInvalidMessages) conn.ws.close(CloseCode.TooManyInvalid, "too many invalid messages");
  }

  private counts(): Record<FloorNumber, number> {
    const counts: Record<FloorNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const c of this.conns.values()) counts[c.floor] += 1;
    return counts;
  }

  private broadcastCounts(): void {
    const msg: ServerMessage = { t: "counts", counts: this.counts() };
    const frame = JSON.stringify(msg);
    for (const c of this.conns.values()) this.sendRaw(c, frame);
    // Every arrival, departure and floor change passes here.
    this.sendStaffGuests();
  }

  private toPublic(c: Connection): PublicPlayer {
    return { id: c.publicId, name: c.profile.name, look: c.profile.look, x: c.move.pos.x, z: c.move.pos.z, ry: c.ry, seat: c.seat };
  }

  private peekRoster(floor: FloorNumber): PeekPlayer[] {
    const players: PeekPlayer[] = [];
    for (const c of this.conns.values()) {
      if (c.floor === floor) players.push({ id: c.publicId, look: c.profile.look, x: round2(c.move.pos.x), z: round2(c.move.pos.z), ry: round2(c.ry) });
    }
    return players;
  }

  /** The roster of `floor` changed: resend the peek to the floor that overlooks it. */
  private refreshPeek(floor: FloorNumber): void {
    const viewer = PEEK_WATCHED_BY[floor];
    if (!viewer) return;
    this.broadcast(viewer, { t: "peek", floor, players: this.peekRoster(floor) });
  }

  private flushSnapshots(): void {
    const byFloor = new Map<FloorNumber, SnapshotRow[]>();
    for (const c of this.conns.values()) {
      if (!c.dirty) continue;
      c.dirty = false;
      const row: SnapshotRow = [c.publicId, round2(c.move.pos.x), round2(c.move.pos.z), round2(c.ry)];
      const rows = byFloor.get(c.floor);
      if (rows) rows.push(row);
      else byFloor.set(c.floor, [row]);
    }
    for (const floor of FLOOR_NUMBERS) {
      const own = byFloor.get(floor);
      const watched = PEEK_WATCHES[floor];
      const below = watched ? byFloor.get(watched) : undefined;
      if (!own && !below) continue;
      this.broadcast(floor, below ? { t: "snap", p: own ?? [], b: below } : { t: "snap", p: own ?? [] });
    }
  }

  private heartbeat(): void {
    for (const c of this.conns.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }

  private broadcast(floor: FloorNumber, msg: ServerMessage, except?: Connection): void {
    const frame = JSON.stringify(msg);
    for (const c of this.conns.values()) if (c.floor === floor && c !== except) this.sendRaw(c, frame);
  }

  private send(conn: Connection, msg: ServerMessage): void {
    this.sendRaw(conn, JSON.stringify(msg));
  }

  private sendRaw(conn: Connection, frame: string): void {
    if (conn.ws.readyState !== conn.ws.OPEN) return;
    if (conn.ws.bufferedAmount > this.opts.maxBufferedBytes) {
      conn.ws.terminate();
      return;
    }
    conn.ws.send(frame);
  }
}

const round2 = (v: number) => Math.round(v * 100) / 100;
