import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import type { FastifyInstance } from "fastify";

import type { AdminSupabaseClient } from "../supabase/admin.js";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".json": "application/json",
};

/**
 * Replaces direct browser Supabase queries for Home examples & discovery library,
 * and serves local disk fallback storage files when R2 is not configured.
 */
export async function registerHomeLibraryAndStorageRoutes(
  app: FastifyInstance,
  options: {
    getAdminClient: () => AdminSupabaseClient;
    localUploadDir?: string | undefined;
  },
) {
  app.get("/api/home/examples", async (_request, reply) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const [catsRes, exRes] = await Promise.all([
      db
        .from("home_example_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      db
        .from("home_example_examples")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
    ]);

    return reply.code(200).send({
      categories: catsRes.data ?? [],
      examples: exRes.data ?? [],
    });
  });

  app.get("/api/home/discovery", async (_request, reply) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const [catsRes, casesRes] = await Promise.all([
      db
        .from("home_discovery_categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      db
        .from("home_discovery_cases")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
    ]);

    return reply.code(200).send({
      categories: catsRes.data ?? [],
      cases: casesRes.data ?? [],
    });
  });

  const baseDir = resolve(options.localUploadDir ?? "/app/uploads");
  app.get<{ Params: { bucket: string; "*": string } }>(
    "/api/storage/:bucket/*",
    async (request, reply) => {
      const bucket = request.params.bucket.replace(/[^a-zA-Z0-9_-]/g, "");
      const rel = request.params["*"] ?? "";
      const full = resolve(join(baseDir, bucket, rel));
      if (!full.startsWith(baseDir)) {
        return reply.code(403).send({ error: { code: "forbidden", message: "Invalid path" } });
      }
      try {
        const buf = await readFile(full);
        const ct = MIME_BY_EXT[extname(full).toLowerCase()] ?? "application/octet-stream";
        return reply
          .header("content-type", ct)
          .header("cache-control", "public, max-age=31536000, immutable")
          .code(200)
          .send(buf);
      } catch {
        return reply.code(404).send({ error: { code: "not_found", message: "Object not found" } });
      }
    },
  );
}
