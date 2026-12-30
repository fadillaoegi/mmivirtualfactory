import { CloseCode, l, type ChatMessage, type ClientMessage, type FloorNumber, type L, type Look, type PeekPlayer, type PresentRequest, type PresentationView, type PublicPlayer, type ServerMessage, type SeatRef, type StaffGuest } from "@mmivf/shared";

export type CallEvent = Extract<ServerMessage, { t: "call" | "signal" }> | { t: "call_error"; message: L };

export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "removed" | "forgotten";

export interface PlayerView {
  id: string;
  name: string;
  look: Look;
  seat: SeatRef | null;
  /** Latest server-accepted pose. Mutated in place by snapshots (no React re-render). */
  target: { x: number; z: number; ry: number };
}

/** Player on the floor visible through the atrium void (no name; rendered without a tag). */
export interface PeekView {
  id: string;
  look: Look;
  /** Mutated in place by snapshots, like PlayerView.target. */
  target: { x: number; z: number; ry: number };
}

export type ChatLine = { kind: "chat"; id: string; msg: ChatMessage } | { kind: "notice"; id: string; text: L };

export interface Bubble {
  id: string;
  text: string;
}

export interface PresenceSnapshot {
  status: ConnectionStatus;
  selfId: string | null;
  floor: FloorNumber | null;
  /** Increases on every welcome; the 3D scene remounts on change. */
  epoch: number;
  /** The floor we asked the lift for, until the server answers. */
  travelling: FloorNumber | null;
  players: readonly PlayerView[];
  /** Live players of the floor seen through the atrium (lobby, when we are on floor 2). */
  peek: readonly PeekView[];
  chat: readonly ChatLine[];
  bubbles: ReadonlyMap<string, Bubble>;
  notice: { id: number; text: L } | null;
  historyMark: string | null;
  counts: Record<FloorNumber, number>;
  /** The presentation of the table we sit at (screen or PDF slides). */
  presentation: PresentationView | null;
  /** Table host only: guests asking to present. */
  presentRequests: readonly PresentRequest[];
  /** Meeting chat of our table call. Starts empty when we join; nothing is kept (Zoom's default). */
  callChat: readonly ChatLine[];
  /** What the server lets us do beyond a normal visit. */
  access: { owner: boolean; staff: boolean };
  /** Staff only: everyone in the building. */
  staffGuests: readonly StaffGuest[];
}

export type PresentMessage = Extract<ClientMessage, { t: "present_request" | "present_decide" | "present_stop" | "present_page" }>;

const MAX_CHAT_LINES = 100;
const MAX_CALL_CHAT = 200;
const BUBBLE_MS = 6000;
const NOTICE_MS = 4000;
const TRAVEL_MS = 5000;

type Listener = () => void;

/** WebSocket client for presence and chat. React subscribes to structural changes only. */
export class PresenceClient {
  private ws: WebSocket | null = null;
  private readonly players = new Map<string, PlayerView>();
  private readonly peek = new Map<string, PeekView>();
  private listeners = new Set<Listener>();
  private snapshot: PresenceSnapshot = {
    status: "connecting",
    selfId: null,
    floor: null,
    epoch: 0,
    travelling: null,
    players: [],
    peek: [],
    chat: [],
    bubbles: new Map(),
    notice: null,
    historyMark: null,
    counts: { 1: 0, 2: 0, 3: 0, 4: 0 },
    presentation: null,
    presentRequests: [],
    callChat: [],
    access: { owner: false, staff: false },
    staffGuests: [],
  };
  private welcomes = 0;
  private travelTimer: ReturnType<typeof setTimeout> | null = null;
  private serverEpoch = 0;
  private lineSeq = 0;
  private noticeSeq = 0;
  private callChatTable: string | null = null;
  private retry = 0;
  private retryTimer: number | null = null;
  private closed = false;

  /** Called when the server moves our own character (welcome spawn or correction). */
  onSelfTeleport: ((x: number, z: number, ry: number | null) => void) | null = null;
  callHandler: ((event: CallEvent) => void) | null = null;
  private lastCall: Extract<CallEvent, { t: "call" }> | null = null;

  latestCall() { return this.lastCall; }

  sendCall(msg: Extract<ClientMessage, { t: "media" | "signal" }>): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  sendPresent(msg: PresentMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  sendStaff(msg: Extract<ClientMessage, { t: "staff_mute" | "staff_remove" }>): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  sendSit(table: string, seat: number): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "sit", table, seat }));
  }

  sendStand(): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "stand" }));
  }

  private clearCall(): void {
    this.lastCall = { t: "call", call: null };
    this.callHandler?.(this.lastCall);
  }

  constructor(private readonly url: string = PresenceClient.defaultUrl()) {}

  /**
   * Starts (or restarts) the connection. Called from an effect, not the constructor, so React
   * StrictMode's mount–unmount–mount cycle can close and reopen the same client.
   */
  open(): void {
    this.closed = false;
    const state = this.ws?.readyState;
    if (state === WebSocket.OPEN || state === WebSocket.CONNECTING) return;
    this.retry = 0;
    this.connect();
  }

  static defaultUrl(): string {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${location.host}/ws`;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): PresenceSnapshot => this.snapshot;

  sendMove(x: number, z: number, ry: number): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "move", x, z, ry, e: this.serverEpoch }));
  }

  sendChat(text: string): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t: "chat", text }));
    return true;
  }

  sendCallChat(text: string): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t: "call_chat", text }));
    return true;
  }

  sendFloor(floor: FloorNumber): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ t: "floor", floor }));
    this.publish({ travelling: floor });
    if (this.travelTimer !== null) clearTimeout(this.travelTimer);
    // No answer at all: show the floor again.
    this.travelTimer = setTimeout(() => this.arrive(), TRAVEL_MS);
  }

  /** The lift ride is over, whether it worked or not. */
  private arrive(): void {
    if (this.travelTimer !== null) clearTimeout(this.travelTimer);
    this.travelTimer = null;
    if (this.snapshot.travelling !== null) this.publish({ travelling: null });
  }

  close(): void {
    this.clearCall();
    this.closed = true;
    if (this.travelTimer !== null) clearTimeout(this.travelTimer);
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.ws?.close();
    this.ws = null;
  }

  private connect(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      if (typeof event.data !== "string") return;
      try {
        this.handle(JSON.parse(event.data) as ServerMessage);
      } catch {
        // Ignore malformed frames.
      }
    };
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.players.clear();
      this.peek.clear();
      this.clearCall();
      if (this.closed) return;
      if (event.code === CloseCode.Forgotten) {
        // Our data was deleted, here or in another tab: back to check-in.
        this.publish({ status: "forgotten", selfId: null, floor: null });
        return;
      }
      if (event.code === CloseCode.Removed) {
        // Staff ended the visit: the server refuses us for a while, so don't retry.
        this.publish({ status: "removed", selfId: null, floor: null });
        return;
      }
      this.publish({ status: "reconnecting", travelling: null, selfId: null, presentation: null, presentRequests: [], callChat: [] });
      const delay = Math.min(10_000, 1000 * 2 ** this.retry++);
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
  }

  private line(text: L): ChatLine[] {
    return this.appendLine({ kind: "notice", id: `n${++this.lineSeq}`, text });
  }

  private handle(msg: ServerMessage): void {
    switch (msg.t) {
      case "welcome": {
        this.clearCall();
        this.retry = 0;
        this.serverEpoch = msg.epoch;
        this.players.clear();
        this.peek.clear();
        for (const p of msg.players) this.players.set(p.id, toView(p));
        const self = this.players.get(msg.selfId);
        if (self) this.onSelfTeleport?.(self.target.x, self.target.z, self.target.ry);
        const chat: ChatLine[] = msg.chat.map((m) => ({ kind: "chat", id: `c${m.id}`, msg: m }));
        this.publish({
          status: "online",
          selfId: msg.selfId,
          floor: msg.floor,
          epoch: ++this.welcomes,
          travelling: null,
          chat,
          bubbles: new Map(),
          historyMark: chat.at(-1)?.id ?? null,
          counts: msg.counts,
          presentation: null,
          presentRequests: [],
          callChat: [],
        });
        this.callChatTable = null;
        break;
      }
      case "access":
        this.publish({ access: { owner: msg.owner, staff: msg.staff }, ...(msg.staff ? {} : { staffGuests: [] }) });
        break;
      case "staff_guests":
        this.publish({ staffGuests: msg.guests });
        break;
      case "chat_removed": {
        const gone = new Set(msg.ids);
        this.publish({
          chat: this.snapshot.chat.filter((line) => line.kind !== "chat" || !gone.has(line.msg.id)),
          bubbles: new Map([...this.snapshot.bubbles].filter(([, b]) => !gone.has(b.id))),
        });
        break;
      }
      case "counts":
        this.publish({ counts: msg.counts });
        break;
      case "join":
        this.players.set(msg.player.id, toView(msg.player));
        this.publish({ chat: this.line(l(`${msg.player.name} datang`, `${msg.player.name} arrived`)) });
        break;
      case "leave": {
        const gone = this.players.get(msg.id);
        if (!gone) break;
        this.players.delete(msg.id);
        const bubbles = new Map(this.snapshot.bubbles);
        bubbles.delete(msg.id);
        this.publish({ bubbles, chat: this.line(l(`${gone.name} pergi`, `${gone.name} left`)) });
        break;
      }
      case "chat": {
        const bubble = { id: msg.msg.id, text: msg.msg.text };
        const bubbles = new Map(this.snapshot.bubbles).set(msg.msg.from, bubble);
        this.publish({ bubbles, chat: this.appendLine({ kind: "chat", id: `c${msg.msg.id}`, msg: msg.msg }) });
        window.setTimeout(() => {
          if (this.snapshot.bubbles.get(msg.msg.from) !== bubble) return;
          const next = new Map(this.snapshot.bubbles);
          next.delete(msg.msg.from);
          this.publish({ bubbles: next });
        }, BUBBLE_MS);
        break;
      }
      case "snap":
        for (const [id, x, z, ry] of msg.p) {
          const p = this.players.get(id);
          if (p) {
            p.target.x = x;
            p.target.z = z;
            p.target.ry = ry;
          }
        }
        for (const [id, x, z, ry] of msg.b ?? []) {
          const p = this.peek.get(id);
          if (p) {
            p.target.x = x;
            p.target.z = z;
            p.target.ry = ry;
          }
        }
        break;
      case "peek": {
        const seen = new Set<string>();
        for (const p of msg.players) {
          seen.add(p.id);
          const cur = this.peek.get(p.id);
          if (cur) {
            // Keep the target object so the scene's interpolation continues smoothly.
            cur.target.x = p.x;
            cur.target.z = p.z;
            cur.target.ry = p.ry;
            this.peek.set(p.id, { ...cur, look: p.look });
          } else {
            this.peek.set(p.id, toPeekView(p));
          }
        }
        for (const id of [...this.peek.keys()]) if (!seen.has(id)) this.peek.delete(id);
        this.publish({});
        break;
      }
      case "profile": {
        const p = this.players.get(msg.id);
        if (p) {
          this.players.set(msg.id, { ...p, name: msg.name, look: msg.look });
          this.publish({});
        }
        break;
      }
      case "seat": {
        const p = this.players.get(msg.id);
        if (!p) break;
        this.players.set(msg.id, { ...p, seat: msg.seat, target: { x: msg.x, z: msg.z, ry: msg.ry } });
        if (msg.id === this.snapshot.selfId) this.onSelfTeleport?.(msg.x, msg.z, msg.ry);
        this.publish({});
        break;
      }
      case "call": {
        this.lastCall = msg;
        // Leaving the call (or moving to another table) empties the meeting chat.
        const table = msg.call ? `${msg.call.floor}#${msg.call.table}` : null;
        if (table !== this.callChatTable) {
          this.callChatTable = table;
          if (this.snapshot.callChat.length > 0) this.publish({ callChat: [] });
        }
        this.callHandler?.(msg);
        break;
      }
      case "call_chat":
        this.publish({ callChat: [...this.snapshot.callChat, { kind: "chat" as const, id: `m${msg.msg.id}`, msg: msg.msg }].slice(-MAX_CALL_CHAT) });
        break;
      case "signal":
        this.callHandler?.(msg);
        break;
      case "presentation":
        this.publish({ presentation: msg.p });
        break;
      case "present_requests":
        this.publish({ presentRequests: msg.requests });
        break;
      case "correct":
        this.arrive();
        this.onSelfTeleport?.(msg.x, msg.z, null);
        break;
      case "error": {
        this.arrive();
        if (msg.code === "screen_busy") this.callHandler?.({ t: "call_error", message: msg.message });
        const notice = { id: ++this.noticeSeq, text: msg.message };
        this.publish({ notice });
        window.setTimeout(() => {
          if (this.snapshot.notice === notice) this.publish({ notice: null });
        }, NOTICE_MS);
        break;
      }
    }
  }

  private appendLine(line: ChatLine): ChatLine[] {
    return [...this.snapshot.chat, line].slice(-MAX_CHAT_LINES);
  }

  private publish(patch: Partial<Omit<PresenceSnapshot, "players" | "peek">>): void {
    this.snapshot = { ...this.snapshot, ...patch, players: [...this.players.values()], peek: [...this.peek.values()] };
    for (const l of this.listeners) l();
  }
}

function toView(p: PublicPlayer): PlayerView {
  return { id: p.id, name: p.name, look: p.look, seat: p.seat, target: { x: p.x, z: p.z, ry: p.ry } };
}

function toPeekView(p: PeekPlayer): PeekView {
  return { id: p.id, look: p.look, target: { x: p.x, z: p.z, ry: p.ry } };
}
