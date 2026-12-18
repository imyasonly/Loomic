import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { adminUpsertBrandTemplateRequestSchema } from "@loomic/shared";

import { writeAuditLog } from "../../features/admin/admin-auth.js";
import type { AdminRouteDeps } from "./dashboard-users.js";

export async function registerAdminContentSkillsTemplateRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
) {
  // ── 1. Home Content (Examples + Discovery) ────────────────────────────────
  app.get("/api/admin/content/home", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "content:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const [exCats, examples, discCats, discCases] = await Promise.all([
      db.from("home_example_categories").select("*").order("sort_order", { ascending: true }),
      db.from("home_example_examples").select("*").order("sort_order", { ascending: true }),
      db.from("home_discovery_categories").select("*").order("sort_order", { ascending: true }),
      db.from("home_discovery_cases").select("*").order("sort_order", { ascending: true }),
    ]);

    return reply.code(200).send({
      exampleCategories: exCats.data ?? [],
      examples: examples.data ?? [],
      discoveryCategories: discCats.data ?? [],
      discoveryCases: discCases.data ?? [],
    });
  });

  app.post("/api/admin/content/examples", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
    if (!ctx) return;

    const body = request.body as Record<string, unknown>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;

    const { data, error } = await db
      .from("home_example_examples")
      .insert({
        category_key: body.category_key,
        title: body.title,
        prompt: body.prompt,
        image_urls: Array.isArray(body.image_urls) ? body.image_urls : [],
        sort_order: Number(body.sort_order ?? 99),
        is_active: body.is_active !== false,
      })
      .select("*")
      .single();

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "content_create_failed", message: error.message } });
    }

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "content.example.create",
      targetType: "home_example",
      targetId: String(data.id),
      afterState: data,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(201).send({ example: data });
  });

  app.patch<{ Params: { id: string } }>(
    "/api/admin/content/examples/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
      if (!ctx) return;

      const body = request.body as Record<string, unknown>;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const patch: Record<string, unknown> = {};
      for (const k of ["category_key", "title", "prompt", "image_urls", "sort_order", "is_active"]) {
        if (body[k] !== undefined) patch[k] = body[k];
      }

      const { data, error } = await db
        .from("home_example_examples")
        .update(patch)
        .eq("id", request.params.id)
        .select("*")
        .single();

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "content_update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "content.example.update",
        targetType: "home_example",
        targetId: request.params.id,
        afterState: patch,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ example: data });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin/content/examples/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("home_example_examples")
        .delete()
        .eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "content_delete_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "content.example.delete",
        targetType: "home_example",
        targetId: request.params.id,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  app.post("/api/admin/content/discovery", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
    if (!ctx) return;

    const body = (request.body ?? {}) as Record<string, unknown>;
    const categoryKey = typeof body.category_key === "string" ? body.category_key.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const coverImageUrl =
      typeof body.cover_image_url === "string" ? body.cover_image_url.trim() : "";
    const seedPrompt = typeof body.seed_prompt === "string" ? body.seed_prompt.trim() : "";

    if (!categoryKey || !title || !coverImageUrl || !seedPrompt) {
      return reply.code(400).send({
        error: {
          code: "invalid_payload",
          message: "category_key, title, cover_image_url and seed_prompt are required",
        },
      });
    }

    const id =
      typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : `disc-${randomUUID().slice(0, 8)}`;
    const authorName =
      typeof body.author_name === "string" && body.author_name.trim()
        ? body.author_name.trim()
        : "Loomic Studio";
    const authorAvatarUrl =
      typeof body.author_avatar_url === "string" ? body.author_avatar_url.trim() : "";
    const caseUrl =
      typeof body.case_url === "string" && body.case_url.trim()
        ? body.case_url.trim()
        : coverImageUrl;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("home_discovery_cases")
      .insert({
        id,
        category_key: categoryKey,
        title,
        cover_image_url: coverImageUrl,
        author_name: authorName,
        author_avatar_url: authorAvatarUrl,
        case_url: caseUrl,
        seed_prompt: seedPrompt,
        view_count: Number.isFinite(Number(body.view_count)) ? Number(body.view_count) : 0,
        like_count: Number.isFinite(Number(body.like_count)) ? Number(body.like_count) : 0,
        sort_order: Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 99,
        is_active: body.is_active !== false,
      })
      .select("*")
      .single();

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "content_create_failed", message: error.message } });
    }

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "content.discovery.create",
      targetType: "home_discovery_case",
      targetId: String(data.id),
      afterState: data,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(201).send({ discoveryCase: data });
  });

  app.patch<{ Params: { id: string } }>(
    "/api/admin/content/discovery/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
      if (!ctx) return;

      const body = request.body as Record<string, unknown>;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const patch: Record<string, unknown> = {};
      for (const k of [
        "category_key",
        "title",
        "cover_image_url",
        "author_name",
        "author_avatar_url",
        "case_url",
        "seed_prompt",
        "view_count",
        "like_count",
        "sort_order",
        "is_active",
      ]) {
        if (body[k] !== undefined) patch[k] = body[k];
      }

      const { data, error } = await db
        .from("home_discovery_cases")
        .update(patch)
        .eq("id", request.params.id)
        .select("*")
        .single();

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "content_update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "content.discovery.update",
        targetType: "home_discovery_case",
        targetId: request.params.id,
        afterState: patch,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ discoveryCase: data });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin/content/discovery/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "content:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("home_discovery_cases")
        .delete()
        .eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "content_delete_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "content.discovery.delete",
        targetType: "home_discovery_case",
        targetId: request.params.id,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // ── 2. Skills Marketplace Management ──────────────────────────────────────
  app.get("/api/admin/skills", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "skills:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("skills")
      .select("*")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "skills_query_failed", message: error.message } });
    }

    return reply.code(200).send({ skills: data ?? [] });
  });

  app.patch<{ Params: { id: string } }>(
    "/api/admin/skills/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "skills:write");
      if (!ctx) return;

      const body = request.body as Record<string, unknown>;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const patch: Record<string, unknown> = {};
      for (const k of [
        "name",
        "description",
        "category",
        "source",
        "is_featured",
        "skill_content",
      ]) {
        if (body[k] !== undefined) patch[k] = body[k];
      }

      const { data, error } = await db
        .from("skills")
        .update(patch)
        .eq("id", request.params.id)
        .select("*")
        .single();

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "skill_update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "skills.update",
        targetType: "skill",
        targetId: request.params.id,
        afterState: patch,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ skill: data });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin/skills/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "skills:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db.from("skills").delete().eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "skill_delete_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "skills.delete",
        targetType: "skill",
        targetId: request.params.id,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // ── 3. Official Brand Kit Templates Management ────────────────────────────
  app.get("/api/admin/brand-templates", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "brand_templates:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("brand_kit_templates")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "templates_query_failed", message: error.message } });
    }

    return reply.code(200).send({
      templates: (data ?? []).map(mapBrandTemplateRow),
    });
  });

  app.post("/api/admin/brand-templates", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "brand_templates:write");
    if (!ctx) return;

    const parsed = adminUpsertBrandTemplateRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("brand_kit_templates")
      .insert({
        name: parsed.data.name,
        description: parsed.data.description,
        category: parsed.data.category,
        cover_url: parsed.data.coverUrl ?? null,
        guidance_text: parsed.data.guidanceText ?? null,
        assets: parsed.data.assets,
        is_active: parsed.data.isActive,
        is_featured: parsed.data.isFeatured,
        sort_order: parsed.data.sortOrder,
        created_by: ctx.user.id,
      })
      .select("*")
      .single();

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "template_create_failed", message: error.message } });
    }

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "brand_template.create",
      targetType: "brand_kit_template",
      targetId: String(data.id),
      afterState: { name: parsed.data.name, category: parsed.data.category },
      ipAddress: ctx.ipAddress,
    });

    return reply.code(201).send({ template: mapBrandTemplateRow(data) });
  });

  app.patch<{ Params: { id: string } }>(
    "/api/admin/brand-templates/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "brand_templates:write");
      if (!ctx) return;

      const parsed = adminUpsertBrandTemplateRequestSchema.partial().safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: { code: "validation_error", message: parsed.error.message } });
      }

      const patch: Record<string, unknown> = {};
      if (parsed.data.name !== undefined) patch.name = parsed.data.name;
      if (parsed.data.description !== undefined) patch.description = parsed.data.description;
      if (parsed.data.category !== undefined) patch.category = parsed.data.category;
      if (parsed.data.coverUrl !== undefined) patch.cover_url = parsed.data.coverUrl;
      if (parsed.data.guidanceText !== undefined) patch.guidance_text = parsed.data.guidanceText;
      if (parsed.data.assets !== undefined) patch.assets = parsed.data.assets;
      if (parsed.data.isActive !== undefined) patch.is_active = parsed.data.isActive;
      if (parsed.data.isFeatured !== undefined) patch.is_featured = parsed.data.isFeatured;
      if (parsed.data.sortOrder !== undefined) patch.sort_order = parsed.data.sortOrder;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data, error } = await db
        .from("brand_kit_templates")
        .update(patch)
        .eq("id", request.params.id)
        .select("*")
        .single();

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "template_update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "brand_template.update",
        targetType: "brand_kit_template",
        targetId: request.params.id,
        afterState: patch,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ template: mapBrandTemplateRow(data) });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin/brand-templates/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "brand_templates:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("brand_kit_templates")
        .delete()
        .eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "template_delete_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "brand_template.delete",
        targetType: "brand_kit_template",
        targetId: request.params.id,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );
}

export function mapBrandTemplateRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ""),
    category: String(row.category ?? "general"),
    coverUrl: row.cover_url ? String(row.cover_url) : null,
    guidanceText: row.guidance_text ? String(row.guidance_text) : null,
    assets: Array.isArray(row.assets) ? row.assets : [],
    isActive: Boolean(row.is_active),
    isFeatured: Boolean(row.is_featured),
    sortOrder: Number(row.sort_order ?? 0),
    usageCount: Number(row.usage_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
