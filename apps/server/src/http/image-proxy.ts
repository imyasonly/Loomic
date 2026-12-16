import type { FastifyInstance } from "fastify";

/**
 * Proxy endpoint for fetching external images server-side, bypassing browser CORS restrictions.
 * Used by the frontend to load generated images into Excalidraw canvas.
 */
export function registerImageProxyRoute(app: FastifyInstance) {
  const staticAllowed = [
    "replicate.delivery",
    "replicate.com",
    "pbxt.replicate.delivery",
    "r2.dev",
    "r2.cloudflarestorage.com",
    "riffwave.top",
  ];

  const dynamicSources = [
    process.env.S3_PUBLIC_BASE_URL,
    process.env.S3_ENDPOINT,
    process.env.ROCK_S3_PUBLIC_BASE_URL,
    process.env.ROCK_S3_ENDPOINT,
    process.env.LOOMIC_WEB_ORIGIN,
  ].filter((v): v is string => Boolean(v));

  const dynamicAllowed = dynamicSources.flatMap((raw) => {
    try {
      return [new URL(raw).hostname];
    } catch {
      return [];
    }
  });

  const allowed = [...new Set([...staticAllowed, ...dynamicAllowed])];

  app.get<{
    Querystring: { url: string };
  }>("/api/proxy-image", async (request, reply) => {
    const { url } = request.query;

    if (!url || typeof url !== "string") {
      return reply.status(400).send({ error: "Missing url parameter" });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return reply.status(400).send({ error: "Invalid URL" });
    }

    if (!allowed.some((domain) => parsedUrl.hostname.endsWith(domain))) {
      return reply.status(403).send({ error: "Domain not allowed" });
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        return reply
          .status(response.status)
          .send({ error: "Upstream fetch failed" });
      }

      const contentType =
        response.headers.get("content-type") ?? "application/octet-stream";
      const buffer = Buffer.from(await response.arrayBuffer());

      return reply
        .header("Content-Type", contentType)
        .header("Cache-Control", "public, max-age=86400")
        .send(buffer);
    } catch {
      return reply.status(502).send({ error: "Failed to fetch upstream image" });
    }
  });
}
