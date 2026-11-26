import { SLIDES_MAX_BYTES, findTable, isFloorNumber, l, type FloorNumber } from "@mmivf/shared";
import type { FastifyInstance } from "fastify";
import type { PresenceHub } from "../realtime/hub";
import { RateLimiter } from "./rate-limit";
import type { GuestResolver } from "./routes";

export interface SlideRouteDeps {
  hub: PresenceHub;
  resolveGuest: GuestResolver;
  uploadsPerMinute: number;
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

function tableParams(params: { floor: string; table: string }): { floor: FloorNumber; table: string } | null {
  const floor = Number(params.floor);
  if (!isFloorNumber(floor) || !findTable(floor, params.table)) return null;
  return { floor, table: params.table };
}

/**
 * PDF slides for a table's presentation (ported from Ghostel's room slides). Kept in the hub's
 * memory only; the hub checks that the uploader is the approved presenter and that downloaders
 * are seated at that table right now.
 */
export function registerSlideRoutes(app: FastifyInstance, deps: SlideRouteDeps): void {
  const uploads = new RateLimiter(deps.uploadsPerMinute, 60_000);

  app.register(async (scope) => {
    // Raw bytes; the type header is not trusted (the hub checks the %PDF- signature).
    scope.addContentTypeParser(["application/pdf", "application/octet-stream"], { parseAs: "buffer", bodyLimit: SLIDES_MAX_BYTES }, (_req, body, done) =>
      done(null, body),
    );

    scope.post<{ Params: { floor: string; table: string } }>("/api/tables/:floor/:table/slides", { bodyLimit: SLIDES_MAX_BYTES }, async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      const guest = await deps.resolveGuest(request);
      if (!guest) return reply.code(401).send({ error: "no_session", message: l("Check-in dulu.", "Check in first.") });
      const at = tableParams(request.params);
      if (!at) return reply.code(404).send({ error: "not_found", message: l("Meja tidak ditemukan.", "That table does not exist.") });
      if (!uploads.take(guest.id)) return reply.code(429).send({ error: "rate_limited", message: l("Terlalu banyak unggahan. Coba lagi sebentar.", "Too many uploads. Try again in a minute.") });
      const body = request.body;
      if (!Buffer.isBuffer(body)) return reply.code(415).send({ error: "bad_file", message: l("Kirim slide sebagai PDF.", "Send the slides as a PDF.") });
      const result = deps.hub.acceptSlides(guest.id, at.floor, at.table, body);
      if (!result.ok) return reply.code(result.status).send({ error: result.error, message: result.message });
      return reply.code(204).send();
    });

    scope.get<{ Params: { floor: string; table: string; token: string } }>("/api/tables/:floor/:table/slides/:token", async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      const guest = await deps.resolveGuest(request);
      if (!guest) return reply.code(401).send({ error: "no_session" });
      const at = tableParams(request.params);
      if (!at || !TOKEN.test(request.params.token)) return reply.code(404).send({ error: "not_found" });
      const data = deps.hub.slidesFor(guest.id, at.floor, at.table, request.params.token);
      if (!data) return reply.code(404).send({ error: "not_found" });
      return reply
        .header("Content-Type", "application/pdf")
        .header("Content-Disposition", 'attachment; filename="slides.pdf"')
        .header("Content-Security-Policy", "sandbox; default-src 'none'")
        .send(data);
    });
  });
}
