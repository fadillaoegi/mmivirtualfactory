import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FACE_SCAN_MODES, GUEST_RETENTION_DAYS, iceServersSchema, type FaceScanMode, type IceServer } from "@mmivf/shared";
import type { TurnConfig } from "./http/turn";

export interface Config {
  production: boolean;
  host: string;
  port: number;
  databaseUrl: string;
  allowedOrigins: ReadonlySet<string>;
  /** Number of reverse-proxy hops whose X-Forwarded-For entries are trusted (0 = none). */
  trustProxy: number;
  /** Directory with the built web app, served same-origin when present. */
  webDist: string | null;
  voiceIceServers: IceServer[];
  /** Own TURN relay (coturn with use-auth-secret): short-lived credentials per request. Null when not configured. */
  turn: TurnConfig | null;
  /** Opens the owner's meeting room. Null: nobody but staff can enter. */
  ownerRoomPin: string | null;
  /** Unlocks staff mode (mute and remove guests, enter the owner's room). Null: staff mode is off. */
  staffPin: string | null;
  /** Guests who have not visited for this many days are deleted. */
  guestRetentionDays: number;
  faceScan: FaceScanMode;
  /** Link behind the WhatsApp buttons; null hides them. */
  whatsapp: string | null;
}

function parseRetention(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return GUEST_RETENTION_DAYS;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error(`GUEST_RETENTION_DAYS must be 1 to 3650, got "${raw}".`);
  return days;
}

function parseFaceScan(raw: string | undefined): FaceScanMode {
  const mode = raw?.trim() || "required";
  const known = FACE_SCAN_MODES.find((m) => m === mode);
  if (!known) throw new Error(`FACE_SCAN must be one of ${FACE_SCAN_MODES.join(", ")}, got "${mode}".`);
  return known;
}

function parsePin(env: NodeJS.ProcessEnv, key: string, min: number): string | null {
  const pin = env[key]?.trim() ?? "";
  if (pin === "") return null;
  if (pin.length < min || pin.length > 64) throw new Error(`${key} must be ${min} to 64 characters.`);
  return pin;
}

/** An international number (spaces, dashes and a leading + are allowed) or an https link, such as a CRM's. */
function parseWhatsapp(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (/^https:\/\//.test(value) && URL.canParse(value)) return new URL(value).href;
  const digits = value.replace(/[\s+()-]/g, "");
  if (digits === "") return null;
  if (!/^[1-9]\d{7,14}$/.test(digits)) throw new Error(`CONTACT_WHATSAPP must be an international number such as 6281234567890 or an https:// link, got "${raw}".`);
  return `https://wa.me/${digits}`;
}

/** TURN_URLS + TURN_SECRET (+ TURN_TTL_SECONDS): both or neither, turn:/turns: URLs only, a long secret in production. */
function parseTurn(env: NodeJS.ProcessEnv, production: boolean): TurnConfig | null {
  const rawUrls = env["TURN_URLS"]?.trim() ?? "";
  const secret = env["TURN_SECRET"] ?? "";
  if (rawUrls === "" && secret === "") return null;
  if (rawUrls === "" || secret === "") throw new Error("TURN_URLS and TURN_SECRET must be set together (or both left empty).");
  const urls = rawUrls
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (urls.length > 5) throw new Error("TURN_URLS takes at most 5 URLs.");
  for (const u of urls) {
    if (!/^turns?:[^\s]+$/.test(u) || u.length > 300) throw new Error(`TURN_URLS entries must start with turn: or turns:, got "${u}".`);
  }
  if (production && secret.length < 32) throw new Error("TURN_SECRET must be at least 32 characters in production (e.g. openssl rand -hex 32).");
  const ttlRaw = env["TURN_TTL_SECONDS"];
  const ttlSeconds = ttlRaw === undefined || ttlRaw === "" ? 3600 : Number(ttlRaw);
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 600 || ttlSeconds > 86_400) {
    throw new Error(`TURN_TTL_SECONDS must be a whole number of seconds from 600 to 86400, got "${ttlRaw}".`);
  }
  return { urls, secret, ttlSeconds };
}

function parseIceServers(raw: string | undefined): IceServer[] {
  if (!raw) return [{ urls: "stun:stun.l.google.com:19302" }];
  try {
    return iceServersSchema.parse(JSON.parse(raw));
  } catch {
    throw new Error("VOICE_ICE_SERVERS must be a valid JSON array of STUN/TURN server configurations.");
  }
}

function parseHops(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 0;
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0 || hops > 5) throw new Error(`TRUST_PROXY must be a hop count 0–5, got "${raw}"`);
  return hops;
}

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key];
  if (!value) throw new Error(`Missing required environment variable ${key}. See .env.example.`);
  return value;
}

/** Production must be served over HTTPS (Secure `__Host-` cookie); plain localhost is allowed for smoke tests. */
function checkProductionOrigins(origins: readonly string[]): void {
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(`ALLOWED_ORIGINS has an invalid entry "${origin}".`);
    }
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
      throw new Error(`ALLOWED_ORIGINS must use https:// in production, got "${origin}".`);
    }
    if (url.origin !== origin) throw new Error(`ALLOWED_ORIGINS entries are bare origins: use "${url.origin}".`);
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env["NODE_ENV"] === "production";
  const port = Number(env["PORT"] ?? "2690");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error(`Invalid PORT: ${env["PORT"]}`);
  const origins = required(env, "ALLOWED_ORIGINS")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (production) checkProductionOrigins(origins);
  const ownerRoomPin = parsePin(env, "OWNER_ROOM_PIN", 6);
  const staffPin = parsePin(env, "STAFF_PIN", 8);
  if (staffPin !== null && staffPin === ownerRoomPin) throw new Error("STAFF_PIN and OWNER_ROOM_PIN must be different.");
  const defaultDist = fileURLToPath(new URL("../../web/dist", import.meta.url));
  const webDist = env["WEB_DIST"] ?? defaultDist;
  return {
    production,
    host: env["HOST"] ?? (production ? "0.0.0.0" : "127.0.0.1"),
    port,
    databaseUrl: required(env, "DATABASE_URL"),
    allowedOrigins: new Set(origins),
    trustProxy: parseHops(env["TRUST_PROXY"]),
    webDist: existsSync(webDist) ? webDist : null,
    voiceIceServers: parseIceServers(env["VOICE_ICE_SERVERS"]),
    turn: parseTurn(env, production),
    ownerRoomPin,
    staffPin,
    guestRetentionDays: parseRetention(env["GUEST_RETENTION_DAYS"]),
    faceScan: parseFaceScan(env["FACE_SCAN"]),
    whatsapp: parseWhatsapp(env["CONTACT_WHATSAPP"]),
  };
}
