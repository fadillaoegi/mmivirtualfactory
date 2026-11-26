import fastifyCookie from "@fastify/cookie";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config";
import { GuestRepository } from "./db/guests";
import { migrate } from "./db/migrate";
import { createPool, type Pool } from "./db/pool";
import { makeGuestResolver, registerRoutes } from "./http/routes";
import { registerSlideRoutes } from "./http/slides";
import { hashSessionToken, isWellFormedToken, sessionCookieName } from "./http/session";
import { registerWeb } from "./http/static";
import { PresenceHub, type HubOptions } from "./realtime/hub";
import { attachWebSocket } from "./realtime/upgrade";

export interface AppOverrides {
  hub?: Partial<HubOptions>;
  profileWritesPerMinute?: number;
  slideUploadsPerMinute?: number;
  logger?: boolean;
}

export interface FactoryApp {
  app: FastifyInstance;
  hub: PresenceHub;
  pool: Pool;
  close: () => Promise<void>;
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

export async function buildApp(config: Config, overrides: AppOverrides = {}): Promise<FactoryApp> {
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  const guests = new GuestRepository(pool);
  const hub = new PresenceHub(overrides.hub);
  const resolveGuest = makeGuestResolver(guests, config.production);

  const app = Fastify({
    logger: overrides.logger ?? { level: config.production ? "info" : "warn" },
    // Trust only the nearest `trustProxy` hops (hop 0 is the socket peer); 0 trusts no proxy headers.
    trustProxy: (_address: string, hop: number) => hop < config.trustProxy,
    bodyLimit: 16 * 1024,
  });

  await app.register(fastifyCookie);

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Permissions-Policy", "camera=(self), microphone=(self), display-capture=(self), geolocation=()");
    const type = String(reply.getHeader("content-type") ?? "");
    if (type.startsWith("text/html")) reply.header("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    return payload;
  });

  registerRoutes(app, {
    guests,
    hub,
    production: config.production,
    allowedOrigins: config.allowedOrigins,
    profileWritesPerMinute: overrides.profileWritesPerMinute ?? 30,
    resolveGuest,
    voiceIceServers: config.voiceIceServers,
    turn: config.turn,
  });
  registerSlideRoutes(app, { hub, resolveGuest, uploadsPerMinute: overrides.slideUploadsPerMinute ?? 6 });

  if (config.webDist) {
    await registerWeb(app, config.webDist);
  }

  const cookieName = sessionCookieName(config.production);
  attachWebSocket({
    server: app.server,
    hub,
    allowedOrigins: config.allowedOrigins,
    authenticate: async (request) => {
      const cookies = app.parseCookie(request.headers.cookie ?? "");
      const token = cookies[cookieName];
      if (!isWellFormedToken(token)) return null;
      return guests.findByTokenHash(hashSessionToken(token));
    },
    onConnected: (guest) => {
      guests.touch(guest.id).catch((error: unknown) => app.log.warn({ error }, "touch failed"));
    },
  });

  hub.start();

  return {
    app,
    hub,
    pool,
    close: async () => {
      hub.stop();
      await app.close();
      await pool.end();
    },
  };
}
