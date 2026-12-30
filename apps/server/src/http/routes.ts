import { l, parseProfileInput, type FaceScanMode, type IceServer } from "@mmivf/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Guest, GuestRepository } from "../db/guests";
import type { Moderation } from "../moderation";
import type { PresenceHub } from "../realtime/hub";
import { RateLimiter } from "./rate-limit";
import { turnCredentials, type TurnConfig } from "./turn";
import { hashSessionToken, isWellFormedToken, newSessionToken, sessionCookieName, sessionCookieOptions } from "./session";

export type GuestResolver = (request: FastifyRequest) => Promise<Guest | null>;

/** The only way routes learn who is calling: the session cookie, looked up by token hash. */
export function makeGuestResolver(guests: GuestRepository, production: boolean): GuestResolver {
  const cookieName = sessionCookieName(production);
  return async (request) => {
    const token = request.cookies[cookieName];
    if (!isWellFormedToken(token)) return null;
    return guests.findByTokenHash(hashSessionToken(token));
  };
}

export interface RouteDeps {
  guests: GuestRepository;
  hub: PresenceHub;
  production: boolean;
  allowedOrigins: ReadonlySet<string>;
  profileWritesPerMinute: number;
  resolveGuest: GuestResolver;
  voiceIceServers: IceServer[];
  turn: TurnConfig | null;
  whatsapp: string | null;
  guestRetentionDays: number;
  faceScan: FaceScanMode;
  moderation: Moderation;
  now?: () => number;
}

export function registerRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const cookieName = sessionCookieName(deps.production);
  const profileWrites = new RateLimiter(deps.profileWritesPerMinute, 60_000);

  // Cross-site request protection: every non-GET API call must come from an allowed Origin.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/")) return;
    if (request.method === "GET" || request.method === "HEAD") return;
    const origin = request.headers.origin;
    if (!origin || !deps.allowedOrigins.has(origin)) {
      return reply.code(403).send({ error: "forbidden_origin", message: "Request origin is not allowed." });
    }
  });

  app.get("/api/health", async () => ({ ok: true }));

  /** Public contact details; nothing here is secret. */
  app.get("/api/info", async () => ({ whatsapp: deps.whatsapp, retentionDays: deps.guestRetentionDays, faceScan: deps.faceScan }));

  app.get("/api/voice", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await deps.resolveGuest(request);
    if (!guest || deps.moderation.isRemoved(guest.id)) return reply.code(401).send({ error: "unauthorized" });
    // TURN credentials (if configured) are only given to checked-in guests, and expire.
    if (!deps.turn) return { iceServers: deps.voiceIceServers };
    return { iceServers: [...deps.voiceIceServers, turnCredentials(deps.turn, (deps.now ?? Date.now)())], ttl: deps.turn.ttlSeconds };
  });

  app.get("/api/me", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await deps.resolveGuest(request);
    if (guest && deps.moderation.isRemoved(guest.id)) return { guest: null, removed: true };
    if (guest) deps.moderation.saw(guest.id, request.ip);
    return { guest: guest ? { name: guest.name, look: guest.look } : null };
  });

  /** "Delete my data": the profile goes and every tab leaves the building. */
  app.delete("/api/me", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await deps.resolveGuest(request);
    // A guest staff sent away keeps the record that keeps them out; it expires like any other.
    if (guest && deps.moderation.isRemoved(guest.id)) return reply.code(403).send({ error: "removed", message: l("Kunjungan Anda diakhiri oleh pengelola. Coba lagi nanti.", "Staff ended your visit. Try again later.") });
    if (guest) {
      await deps.guests.delete(guest.id);
      deps.hub.forget(guest.id);
      deps.moderation.forget(guest.id);
    }
    const { maxAge: _, ...cookie } = sessionCookieOptions(deps.production);
    reply.clearCookie(cookieName, cookie);
    return reply.code(204).send();
  });

  app.put("/api/me", { bodyLimit: 4096 }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!profileWrites.take(request.ip)) {
      return reply.code(429).send({ error: "rate_limited", message: l("Terlalu banyak perubahan. Coba lagi sebentar lagi.", "Too many changes. Try again in a moment.") });
    }
    const input = parseProfileInput(request.body);
    if (!input.ok) return reply.code(400).send({ error: "invalid_profile", field: input.field, message: input.message });
    const existing = await deps.resolveGuest(request);
    // A known guest behind the same address keeps working; only the removed one and new check-ins wait.
    if (existing ? deps.moderation.isRemoved(existing.id) : deps.moderation.isAddressRemoved(request.ip)) {
      return reply.code(403).send({ error: "removed", message: l("Kunjungan Anda diakhiri oleh pengelola. Coba lagi nanti.", "Staff ended your visit. Try again later.") });
    }
    let guest: Guest;
    if (existing) {
      guest = await deps.guests.updateProfile(existing.id, input.value);
    } else {
      const token = newSessionToken();
      guest = await deps.guests.create(hashSessionToken(token), input.value);
      reply.setCookie(cookieName, token, sessionCookieOptions(deps.production));
    }
    deps.moderation.saw(guest.id, request.ip);
    deps.hub.updateProfile(guest.id, { name: guest.name, look: guest.look });
    return { guest: { name: guest.name, look: guest.look } };
  });
}
