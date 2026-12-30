import { z } from "zod";
import type { L } from "./i18n";
import type { ChatMessage } from "./chat";
import type { FloorNumber } from "./layout";
import type { Look } from "./profile";
import type { SeatRef } from "./tables";
import { PRESENT_MODES, SLIDES_MAX_PAGES, signalSchema, streamIdSchema, type CallState, type PresentRequest, type PresentationView, type VoiceSignalData } from "./calls";

/** Max bytes accepted in one WebSocket frame from a client. */
export const MAX_CLIENT_FRAME_BYTES = 64 * 1024;
/** Server broadcast rate for position snapshots. */
export const SNAPSHOT_HZ = 15;
/** Client send rate for its own position. */
export const CLIENT_MOVE_HZ = 20;

const coordinate = z.number().min(-1e4).max(1e4);

export const clientMessageSchema = z.discriminatedUnion("t", [
  // `e` is the scene epoch from the latest welcome; moves from a previous floor are dropped.
  z.strictObject({
    t: z.literal("move"),
    x: coordinate,
    z: coordinate,
    ry: z.number().min(-100).max(100),
    e: z.number().int().min(0).max(1e9).optional(),
  }),
  // Loose cap here; the real limit (CHAT_MAX characters after normalising) is applied by validateChat.
  z.strictObject({ t: z.literal("chat"), text: z.string().max(1000) }),
  // Meeting chat: only the members of the sender's table call receive it (checked on the server).
  z.strictObject({ t: z.literal("call_chat"), text: z.string().max(1000) }),
  z.strictObject({ t: z.literal("floor"), floor: z.number().int().min(1).max(4) }),
  z.strictObject({ t: z.literal("sit"), table: z.string().regex(/^[a-z0-9-]{1,24}$/), seat: z.number().int().min(0).max(3) }),
  z.strictObject({ t: z.literal("stand") }),
  z.strictObject({ t: z.literal("media"), mic: z.boolean(), cam: streamIdSchema.nullable(), screen: streamIdSchema.nullable() }),
  z.strictObject({ t: z.literal("signal"), to: z.string().min(1).max(32), data: signalSchema }),
  // Presentations: anyone seated may ask; the table's host presents directly and decides (checked on the server).
  z.strictObject({ t: z.literal("present_request"), mode: z.enum(PRESENT_MODES) }),
  z.strictObject({ t: z.literal("present_decide"), id: z.string().min(1).max(32), allow: z.boolean() }),
  z.strictObject({ t: z.literal("present_stop") }),
  // Moderation: only guests who unlocked staff mode (checked on the server).
  z.strictObject({ t: z.literal("staff_mute"), id: z.string().min(1).max(32), on: z.boolean() }),
  z.strictObject({ t: z.literal("staff_remove"), id: z.string().min(1).max(32) }),
  z.strictObject({ t: z.literal("present_page"), page: z.number().int().min(1).max(SLIDES_MAX_PAGES), pages: z.number().int().min(1).max(SLIDES_MAX_PAGES) }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export type ParseResult = { ok: true; msg: ClientMessage } | { ok: false; reason: string };

/** Parses one untrusted text frame from a client. */
export function parseClientMessage(raw: string): ParseResult {
  if (raw.length > MAX_CLIENT_FRAME_BYTES) return { ok: false, reason: "too_large" };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "bad_json" };
  }
  const parsed = clientMessageSchema.safeParse(data);
  if (!parsed.success) return { ok: false, reason: "bad_shape" };
  if (parsed.data.t !== "signal" && raw.length > 4096) return { ok: false, reason: "too_large" };
  return { ok: true, msg: parsed.data };
}

export interface PublicPlayer {
  /** Per-connection public ID. Never the guest ID or session token. */
  id: string;
  name: string;
  look: Look;
  x: number;
  z: number;
  ry: number;
  seat: SeatRef | null;
}

/** Compact snapshot row: [id, x, z, ry]. */
export type SnapshotRow = [id: string, x: number, z: number, ry: number];

/**
 * Player on a floor that is visible from another floor (the lobby seen through the floor-2
 * atrium void). Carries no name on purpose: no nametag is rendered for peeked players.
 */
export interface PeekPlayer {
  id: string;
  look: Look;
  x: number;
  z: number;
  ry: number;
}

/** One visitor in the staff panel, on any floor. */
export interface StaffGuest {
  id: string;
  name: string;
  floor: FloorNumber;
  muted: boolean;
  /** Fellow staff can not be muted or removed. */
  staff: boolean;
}

export type ServerMessage =
  | {
      t: "welcome";
      selfId: string;
      /** Increases on every floor change; echo it in moves. */
      epoch: number;
      floor: FloorNumber;
      players: PublicPlayer[];
      chat: ChatMessage[];
      /** Guests online per floor, for the elevator panel. */
      counts: Record<FloorNumber, number>;
    }
  | { t: "join"; player: PublicPlayer }
  | { t: "leave"; id: string }
  /** `b` carries rows of the floor visible below through the atrium (floor 1, sent to floor 2). */
  | { t: "snap"; p: SnapshotRow[]; b?: SnapshotRow[] }
  /** Full roster of the peeked floor; replaces the client's previous peek state. */
  | { t: "peek"; floor: FloorNumber; players: PeekPlayer[] }
  | { t: "profile"; id: string; name: string; look: Look }
  | { t: "correct"; x: number; z: number }
  | { t: "seat"; id: string; seat: SeatRef | null; x: number; z: number; ry: number }
  | { t: "call"; call: CallState | null }
  /** The table's presentation (screen share or PDF slides); null when nobody presents. Seated members only. */
  | { t: "presentation"; p: PresentationView | null }
  /** Host only: guests asking to present. */
  | { t: "present_requests"; requests: PresentRequest[] }
  | { t: "signal"; from: string; data: VoiceSignalData }
  | { t: "chat"; msg: ChatMessage }
  /** Meeting chat line, sent to the members of one table call only; never stored, never a bubble. */
  | { t: "call_chat"; msg: ChatMessage }
  /** Chat lines taken down by staff. */
  | { t: "chat_removed"; ids: string[] }
  /** What this guest may do beyond a normal visit. */
  | { t: "access"; owner: boolean; staff: boolean }
  /** Staff only: everyone in the building. */
  | { t: "staff_guests"; guests: StaffGuest[] }
  | { t: "counts"; counts: Record<FloorNumber, number> }
  | { t: "error"; code: ErrorCode; message: L };

export type ErrorCode = "chat_invalid" | "chat_rate_limited" | "seat_denied" | "screen_busy" | "present" | "call_chat" | "muted" | "staff";

/** WebSocket close codes used by the server (4000–4999 are application codes). */
export const CloseCode = {
  TooManyInvalid: 4001,
  RateLimited: 4002,
  /** Staff ended this guest's visit; reconnecting is refused for a while. */
  Removed: 4003,
  /** The guest deleted their own data. */
  Forgotten: 4004,
} as const;
