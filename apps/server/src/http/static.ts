import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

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

export async function registerWeb(app: FastifyInstance, root: string, publicUrl: string | null = null): Promise<void> {
  /** The page, with its link-preview addresses made absolute. Read each time, like the other files. */
  const page = async () => {
    const html = await readFile(join(root, "index.html"), "utf8");
    return publicUrl ? html.replace(/(<meta property="og:(?:image|url)" content=")\//g, `$1${publicUrl}/`) : html;
  };
  const sendPage = async (reply: FastifyReply) => reply.header("Cache-Control", "no-cache").type("text/html; charset=utf-8").send(await page());
  app.get("/", (_request, reply) => sendPage(reply));
  app.get("/index.html", (_request, reply) => sendPage(reply));

  await app.register(fastifyStatic, {
    root,
    // Resolve files on each request so a running server can serve newly built hashed assets.
    wildcard: true,
    index: false,
    // Uses a .br file next to the original when the build made one.
    preCompressed: true,
    setHeaders(reply, filePath) {
      if (filePath.includes("/assets/")) reply.header("Cache-Control", "public, max-age=31536000, immutable");
      else reply.header("Cache-Control", "no-cache");
    },
  });
  app.setNotFoundHandler((request, reply) => {
    if (isPageNavigation(request)) return sendPage(reply);
    return reply.code(404).header("Cache-Control", "no-store").send({ error: "not_found" });
  });
}
