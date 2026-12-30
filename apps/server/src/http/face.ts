import { FACE_BODY_MAX_BYTES, FACE_IMAGE_MAX_BYTES, FACE_PATCH_SIZE, faceSchema, jpegSize, l, type FaceScanMode } from "@mmivf/shared";
import type { FastifyInstance } from "fastify";
import type { Guest, GuestRepository } from "../db/guests";
import type { Moderation } from "../moderation";
import type { PresenceHub } from "../realtime/hub";
import { RateLimiter } from "./rate-limit";
import type { GuestResolver } from "./routes";

export interface FaceDeps {
  guests: GuestRepository;
  hub: PresenceHub;
  moderation: Moderation;
  resolveGuest: GuestResolver;
  mode: FaceScanMode;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A guest's own scanned face: only they can set or delete it, only checked-in guests can see it. */
export function registerFace(app: FastifyInstance, deps: FaceDeps): void {
  const writes = new RateLimiter(10, 60_000);
  const present = async (request: Parameters<GuestResolver>[0]): Promise<Guest | null> => {
    const guest = await deps.resolveGuest(request);
    return guest && !deps.moderation.isRemoved(guest.id) ? guest : null;
  };
  const unauthorized = { error: "no_session", message: l("Check-in dulu.", "Check in first.") };
  const show = (guest: Guest, face: string | null) => {
    const { face: _, ...rest } = guest.look;
    const look = face ? { ...rest, face } : rest;
    deps.hub.updateProfile(guest.id, { name: guest.name, look });
    return { guest: { name: guest.name, look } };
  };

  app.put("/api/me/face", { bodyLimit: FACE_BODY_MAX_BYTES }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await present(request);
    if (!guest) return reply.code(401).send(unauthorized);
    if (deps.mode === "off") return reply.code(404).send({ error: "not_found" });
    if (!writes.take(guest.id)) return reply.code(429).send({ error: "rate_limited", message: l("Terlalu banyak scan. Coba lagi sebentar lagi.", "Too many scans. Try again in a moment.") });
    const bad = () => reply.code(400).send({ error: "invalid_face", message: l("Hasil scan tidak terbaca. Coba scan lagi.", "That scan could not be read. Please scan again.") });
    const face = faceSchema.safeParse(request.body);
    if (!face.success) return bad();
    const { image, ...details } = face.data;
    const bytes = Buffer.from(image, "base64");
    const size = jpegSize(bytes);
    if (bytes.length > FACE_IMAGE_MAX_BYTES || size?.width !== FACE_PATCH_SIZE || size.height !== FACE_PATCH_SIZE) return bad();
    return show(guest, await deps.guests.saveFace(guest.id, bytes, details));
  });

  app.delete("/api/me/face", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const guest = await present(request);
    if (!guest) return reply.code(401).send(unauthorized);
    await deps.guests.deleteFace(guest.id);
    return show(guest, null);
  });

  app.get<{ Params: { id: string } }>("/api/faces/:id", async (request, reply) => {
    // Not kept by the browser: a deleted face must not live on in other guests' caches.
    reply.header("Cache-Control", "no-store");
    if (!(await present(request))) return reply.code(401).send(unauthorized);
    const face = UUID.test(request.params.id) ? await deps.guests.face(request.params.id) : null;
    return face ?? reply.code(404).send({ error: "not_found" });
  });
}
