import { createHash, timingSafeEqual } from "node:crypto";
import { l } from "@mmivf/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Moderation } from "../moderation";
import type { PresenceHub } from "../realtime/hub";
import { RateLimiter } from "./rate-limit";
import type { GuestResolver } from "./routes";

export interface UnlockDeps {
  hub: PresenceHub;
  moderation: Moderation;
  resolveGuest: GuestResolver;
  ownerRoomPin: string | null;
  staffPin: string | null;
  triesPerMinute: number;
}

const bodySchema = z.strictObject({ area: z.enum(["owner", "staff"]), pin: z.string().min(1).max(64) });

const digest = (text: string) => createHash("sha256").update(text, "utf8").digest();
const samePin = (given: string, expected: string | null) => expected !== null && timingSafeEqual(digest(given), digest(expected));

/** PIN entry for the owner's room and for staff mode. Tries are limited per address, right or wrong. */
export function registerUnlock(app: FastifyInstance, deps: UnlockDeps): void {
  const perMinute = new RateLimiter(deps.triesPerMinute, 60_000);
  const perHour = new RateLimiter(deps.triesPerMinute * 6, 3_600_000);

  app.post("/api/unlock", { bodyLimit: 1024 }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await deps.resolveGuest(request);
    if (!guest || deps.moderation.isRemoved(guest.id)) return reply.code(401).send({ error: "no_session", message: l("Check-in dulu.", "Check in first.") });
    if (!perMinute.take(request.ip) || !perHour.take(request.ip)) {
      return reply.code(429).send({ error: "rate_limited", message: l("Terlalu banyak percobaan. Coba lagi nanti.", "Too many tries. Try again later.") });
    }
    const body = bodySchema.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "bad_request", message: l("Masukkan PIN.", "Enter the PIN.") });
    const { area, pin } = body.data;
    if ((area === "owner" ? (deps.ownerRoomPin ?? deps.staffPin) : deps.staffPin) === null) {
      return reply.code(503).send({ error: "not_configured", message: l("PIN belum diatur di server.", "No PIN has been set on the server.") });
    }
    // The staff PIN also opens the owner's room, since staff may enter it anyway.
    const staff = samePin(pin, deps.staffPin);
    const owner = area === "owner" && samePin(pin, deps.ownerRoomPin);
    if (!staff && !owner) {
      request.log.warn({ area, guest: guest.id }, "wrong PIN");
      return reply.code(403).send({ error: "wrong_pin", message: l("PIN salah.", "Wrong PIN.") });
    }
    if (staff && area === "staff") deps.moderation.grantStaff(guest.id);
    else deps.moderation.grantOwner(guest.id);
    deps.hub.refreshAccess(guest.id);
    return { ok: true };
  });
}
