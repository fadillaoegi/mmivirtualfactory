import { l, parseProfileInput, type IceServer } from "@mmivf/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Guest, GuestRepository } from "../db/guests";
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

  app.get("/api/voice", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!(await deps.resolveGuest(request))) return reply.code(401).send({ error: "unauthorized" });
    // TURN credentials (if configured) are only given to checked-in guests, and expire.
    if (!deps.turn) return { iceServers: deps.voiceIceServers };
    return { iceServers: [...deps.voiceIceServers, turnCredentials(deps.turn, (deps.now ?? Date.now)())], ttl: deps.turn.ttlSeconds };
  });

  app.get("/api/me", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await deps.resolveGuest(request);
    return { guest: guest ? { name: guest.name, look: guest.look } : null };
  });

  app.put("/api/me", { bodyLimit: 4096 }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!profileWrites.take(request.ip)) {
      return reply.code(429).send({ error: "rate_limited", message: l("Terlalu banyak perubahan. Coba lagi sebentar lagi.", "Too many changes. Try again in a moment.") });
    }
    const input = parseProfileInput(request.body);
    if (!input.ok) return reply.code(400).send({ error: "invalid_profile", field: input.field, message: input.message });
    const existing = await deps.resolveGuest(request);
    let guest: Guest;
    if (existing) {
      guest = await deps.guests.updateProfile(existing.id, input.value);
    } else {
      const token = newSessionToken();
      guest = await deps.guests.create(hashSessionToken(token), input.value);
      reply.setCookie(cookieName, token, sessionCookieOptions(deps.production));
    }
    deps.hub.updateProfile(guest.id, { name: guest.name, look: guest.look });
    return { guest: { name: guest.name, look: guest.look } };
  });
}
