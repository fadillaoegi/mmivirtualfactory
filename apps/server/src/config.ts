import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { iceServersSchema, type IceServer } from "@mmivf/shared";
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
  };
}
