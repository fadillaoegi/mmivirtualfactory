import { z } from "zod";
import type { FloorNumber } from "./layout";

export const streamIdSchema = z.string().regex(/^[A-Za-z0-9{}-]{1,64}$/);
export const SDP_MAX = 48 * 1024;
export const signalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("offer"), sdp: z.string().min(1).max(SDP_MAX) }),
  z.strictObject({ kind: z.literal("answer"), sdp: z.string().min(1).max(SDP_MAX) }),
  z.strictObject({ kind: z.literal("ice"), candidate: z.string().max(2048), sdpMid: z.string().max(128).nullable(), sdpMLineIndex: z.number().int().min(0).max(64).nullable() }),
]);
export type VoiceSignalData = z.infer<typeof signalSchema>;
export const iceServerSchema = z.strictObject({
  urls: z.union([z.string().regex(/^(stun|stuns|turn|turns):\S+$/), z.array(z.string().regex(/^(stun|stuns|turn|turns):\S+$/)).min(1).max(8)]),
  username: z.string().max(256).optional(),
  credential: z.string().max(1024).optional(),
});
export const iceServersSchema = z.array(iceServerSchema).max(8);
export type IceServer = z.infer<typeof iceServerSchema>;

export interface CallMember {
  id: string;
  name: string;
  mic: boolean;
  cam: string | null;
  screen: string | null;
  seat: number;
}
export interface CallState {
  floor: FloorNumber;
  table: string;
  members: CallMember[];
  /** The member seated longest: presents directly and decides who else may present. */
  host: string | null;
}
export const CAMERA_CONSTRAINTS = { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } } as const;
export const SCREEN_CONSTRAINTS = { width: { ideal: 1280, max: 1920 }, height: { ideal: 720, max: 1080 }, frameRate: { ideal: 8, max: 15 } } as const;
/**
 * Sound shared with the screen (a tab's or the system's audio, e.g. a product video). Speech
 * processing is off because it is music and film sound, not a voice.
 */
export const SCREEN_AUDIO = { echoCancellation: false, noiseSuppression: false, autoGainControl: false } as const;

// ---- presentations at a table (adapted from Ghostel's room presentations) ----

export const PRESENT_MODES = ["screen", "pdf"] as const;
export type PresentMode = (typeof PRESENT_MODES)[number];
/** PDF slides are kept in server memory only, and only this big. */
export const SLIDES_MAX_BYTES = 10 * 1024 * 1024;
export const SLIDES_MAX_PAGES = 2000;

/** What a table's meeting knows about its current presentation. */
export interface PresentationView {
  /** Public connection id of the presenter. */
  presenter: string;
  name: string;
  mode: PresentMode;
  /** PDF only: current page (1-based) and page count once the presenter's viewer knows it. */
  page: number;
  pages: number | null;
  /** PDF only: download token, null until the file is uploaded. */
  file: string | null;
}

export interface PresentRequest {
  id: string;
  name: string;
  mode: PresentMode;
}
