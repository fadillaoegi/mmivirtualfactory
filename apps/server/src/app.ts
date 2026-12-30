import fastifyCookie from "@fastify/cookie";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config";
import { GuestRepository } from "./db/guests";
import { migrate } from "./db/migrate";
import { createPool, type Pool } from "./db/pool";
import { makeGuestResolver, registerRoutes } from "./http/routes";
import { registerSlideRoutes } from "./http/slides";
import { hashSessionToken, isWellFormedToken, sessionCookieName } from "./http/session";
import { registerFace } from "./http/face";
import { registerUnlock } from "./http/unlock";
import { registerWeb } from "./http/static";
import { Moderation } from "./moderation";
import { PresenceHub, type HubOptions } from "./realtime/hub";
import { attachWebSocket } from "./realtime/upgrade";

export interface AppOverrides {
  hub?: Partial<HubOptions>;
  profileWritesPerMinute?: number;
  slideUploadsPerMinute?: number;
  unlockTriesPerMinute?: number;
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
  // WebAssembly only (the face scan); it does not allow eval of scripts.
  "script-src 'self' 'wasm-unsafe-eval'",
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
  const resolveGuest = makeGuestResolver(guests, config.production);

  const app = Fastify({
    logger: overrides.logger ?? { level: config.production ? "info" : "warn" },
    // Trust only the nearest `trustProxy` hops (hop 0 is the socket peer); 0 trusts no proxy headers.
    trustProxy: (_address: string, hop: number) => hop < config.trustProxy,
    bodyLimit: 16 * 1024,
  });

  const moderation = new Moderation();
  const hub = new PresenceHub({ audit: (action, detail) => app.log.warn({ action, ...detail }, "staff action"), ...overrides.hub }, moderation);

  await app.register(fastifyCookie);

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Permissions-Policy", "camera=(self), microphone=(self), display-capture=(self), geolocation=()");
    const type = String(reply.getHeader("content-type") ?? "");
    // A worker does not take over the page's policy; it goes by the header of its own script.
    if (/^(text\/html|(text|application)\/javascript)/.test(type)) reply.header("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    return payload;
  });

  registerRoutes(app, {
    guests,
    hub,
    production: config.production,
    allowedOrigins: config.allowedOrigins,
    profileWritesPerMinute: overrides.profileWritesPerMinute ?? 60,
    resolveGuest,
    voiceIceServers: config.voiceIceServers,
    turn: config.turn,
    whatsapp: config.whatsapp,
    guestRetentionDays: config.guestRetentionDays,
    faceScan: config.faceScan,
    moderation,
  });
  registerUnlock(app, {
    hub,
    moderation,
    resolveGuest,
    ownerRoomPin: config.ownerRoomPin,
    staffPin: config.staffPin,
    triesPerMinute: overrides.unlockTriesPerMinute ?? 5,
  });
  registerFace(app, { guests, hub, moderation, resolveGuest, mode: config.faceScan });
  registerSlideRoutes(app, { hub, resolveGuest, uploadsPerMinute: overrides.slideUploadsPerMinute ?? 6 });

  if (config.webDist) {
    // Link previews need an absolute image address: the public site is the first https origin.
    await registerWeb(app, config.webDist, [...config.allowedOrigins].find((o) => o.startsWith("https://")) ?? null);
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

  const cleanUp = () =>
    guests.deleteInactive(config.guestRetentionDays).then(
      (n) => n > 0 && app.log.info({ deleted: n }, "inactive guests deleted"),
      (error: unknown) => app.log.warn({ error }, "deleting inactive guests failed"),
    );
  await cleanUp();
  const cleanUpTimer = setInterval(cleanUp, 24 * 3_600_000);
  cleanUpTimer.unref();

  return {
    app,
    hub,
    pool,
    close: async () => {
      clearInterval(cleanUpTimer);
      hub.stop();
      await app.close();
      await pool.end();
    },
  };
}
