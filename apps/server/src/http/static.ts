import { extname } from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyRequest } from "fastify";

/** Only HTML navigations to application routes may use the SPA shell. */
function isPageNavigation(request: FastifyRequest): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    return false;
  }
  if (/^\/(api|ws|assets|src|node_modules)(\/|$)/.test(path) || extname(path)) return false;
  const destination = request.headers["sec-fetch-dest"];
  if (destination && destination !== "document") return false;
  return destination === "document" || (request.headers.accept ?? "").split(",").some((part) => {
    const [type, ...parameters] = part.trim().split(";");
    const quality = parameters.find((p) => p.trim().startsWith("q="));
    return type === "text/html" && (quality === undefined || Number(quality.trim().slice(2)) > 0);
  });
}

export async function registerWeb(app: FastifyInstance, root: string): Promise<void> {
  await app.register(fastifyStatic, {
    root,
    // Resolve files on each request so a running server can serve newly built hashed assets.
    wildcard: true,
    setHeaders(reply, filePath) {
      if (filePath.includes("/assets/")) reply.header("Cache-Control", "public, max-age=31536000, immutable");
      else reply.header("Cache-Control", "no-cache");
    },
  });
  app.setNotFoundHandler((request, reply) => {
    if (isPageNavigation(request)) return reply.header("Cache-Control", "no-cache").sendFile("index.html");
    return reply.code(404).header("Cache-Control", "no-store").send({ error: "not_found" });
  });
}
