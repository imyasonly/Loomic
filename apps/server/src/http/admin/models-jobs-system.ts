import type { FastifyInstance } from "fastify";
import {
  adminCreateCredentialRequestSchema,
  adminUpdateCredentialRequestSchema,
  adminUpsertModelRequestSchema,
} from "@loomic/shared";

import { writeAuditLog } from "../../features/admin/admin-auth.js";
import { encryptSecret, maskApiKey } from "../../features/admin/crypto.js";
import type { DynamicModelsService } from "../../features/admin/dynamic-models-service.js";
import type { AdminRouteDeps } from "./dashboard-users.js";

const DEFAULT_SEED_MODELS = [
  {
    id: "google:gemini-3-flash-preview",
    capability: "llm",
    provider: "google",
    display_name: "Gemini 3 Flash",
    description: "Fast multimodal agent model",
    credit_cost: 0,
    min_plan: "free",
    is_enabled: true,
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "google:gemini-2.5-pro",
    capability: "llm",
    provider: "google",
    display_name: "Gemini 2.5 Pro",
    description: "High-reasoning multimodal agent model",
    credit_cost: 0,
    min_plan: "starter",
    is_enabled: true,
    is_featured: false,
    sort_order: 20,
  },
  {
    id: "openai:gpt-4.1",
    capability: "llm",
    provider: "openai",
    display_name: "GPT-4.1",
    description: "OpenAI flagship coding & design reasoning model",
    credit_cost: 0,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 30,
  },
  {
    id: "openai:gpt-4o",
    capability: "llm",
    provider: "openai",
    display_name: "GPT-4o",
    description: "OpenAI omni multimodal model",
    credit_cost: 0,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 40,
  },
  {
    id: "google:imagen-4.0-generate-001",
    capability: "image",
    provider: "google",
    display_name: "Google Imagen 4",
    description: "High-fidelity brand & marketing image generation",
    credit_cost: 10,
    min_plan: "free",
    is_enabled: true,
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "openai:gpt-image-1",
    capability: "image",
    provider: "openai",
    display_name: "OpenAI GPT Image 1",
    description: "Text-accurate graphic & layout image generation",
    credit_cost: 15,
    min_plan: "starter",
    is_enabled: true,
    is_featured: true,
    sort_order: 20,
  },
  {
    id: "replicate:black-forest-labs/flux-kontext-pro",
    capability: "image",
    provider: "replicate",
    display_name: "Flux Kontext Pro",
    description: "Context-aware image editing & generation",
    credit_cost: 12,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 30,
  },
  {
    id: "google:veo-3.1-generate-preview",
    capability: "video",
    provider: "google",
    display_name: "Google Veo 3.1",
    description: "Cinematic video generation with native audio",
    credit_cost: 60,
    min_plan: "pro",
    is_enabled: true,
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "replicate:kwaivgi/kling-v2.0",
    capability: "video",
    provider: "replicate",
    display_name: "Kling v2.0",
    description: "Commercial motion & product video generation",
    credit_cost: 50,
    min_plan: "starter",
    is_enabled: true,
    is_featured: false,
    sort_order: 20,
  },
];

export async function registerAdminModelsJobsSystemRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps & { dynamicModelsService: DynamicModelsService },
) {
  // ── 1. Dynamic Model Catalog ──────────────────────────────────────────────
  app.get("/api/admin/models", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "models:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("model_catalog")
      .select("*")
      .order("capability", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "models_query_failed", message: error.message } });
    }

    const models = (data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      capability: row.capability,
      provider: String(row.provider),
      displayName: String(row.display_name),
      description: String(row.description ?? ""),
      creditCost: Number(row.credit_cost ?? 0),
      minPlan: String(row.min_plan ?? "free"),
      isEnabled: Boolean(row.is_enabled),
      isFeatured: Boolean(row.is_featured),
      sortOrder: Number(row.sort_order ?? 0),
      config: (row.config as Record<string, unknown>) ?? {},
      updatedAt: String(row.updated_at),
    }));

    return reply.code(200).send({ models });
  });

  app.post("/api/admin/models/seed-defaults", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "models:write");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { error } = await db
      .from("model_catalog")
      .upsert(DEFAULT_SEED_MODELS, { onConflict: "id", ignoreDuplicates: true });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "models_seed_failed", message: error.message } });
    }

    deps.dynamicModelsService.invalidateCache();

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "models.seed_defaults",
      targetType: "model_catalog",
      afterState: { count: DEFAULT_SEED_MODELS.length },
      ipAddress: ctx.ipAddress,
    });

    return reply.code(200).send({ ok: true, count: DEFAULT_SEED_MODELS.length });
  });

  app.post("/api/admin/models", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "models:write");
    if (!ctx) return;

    const parsed = adminUpsertModelRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const payload = {
      id: parsed.data.id,
      capability: parsed.data.capability,
      provider: parsed.data.provider,
      display_name: parsed.data.displayName,
      description: parsed.data.description,
      credit_cost: parsed.data.creditCost,
      min_plan: parsed.data.minPlan,
      is_enabled: parsed.data.isEnabled,
      is_featured: parsed.data.isFeatured,
      sort_order: parsed.data.sortOrder,
      config: parsed.data.config,
    };

    const { data, error } = await db
      .from("model_catalog")
      .upsert(payload, { onConflict: "id" })
      .select("*")
      .single();

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "model_save_failed", message: error.message } });
    }

    deps.dynamicModelsService.invalidateCache();

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "models.upsert",
      targetType: "model_catalog",
      targetId: parsed.data.id,
      afterState: payload,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(200).send({ model: data });
  });

  app.delete<{ Params: { id: string } }>(
    "/api/admin/models/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "models:write");
      if (!ctx) return;

      const modelId = decodeURIComponent(request.params.id);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db.from("model_catalog").delete().eq("id", modelId);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "model_delete_failed", message: error.message } });
      }

      deps.dynamicModelsService.invalidateCache();

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "models.delete",
        targetType: "model_catalog",
        targetId: modelId,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // ── 2. Provider Credentials Pool (Encrypted) ──────────────────────────────
  app.get("/api/admin/credentials", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "credentials:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("provider_credentials")
      .select("id, provider, label, base_url, key_hint, is_active, priority, extra_config, updated_at")
      .order("provider", { ascending: true })
      .order("priority", { ascending: false });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "credentials_query_failed", message: error.message } });
    }

    const credentials = (data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      provider: String(row.provider),
      label: String(row.label),
      baseUrl: row.base_url ? String(row.base_url) : null,
      keyHint: String(row.key_hint ?? "****"),
      isActive: Boolean(row.is_active),
      priority: Number(row.priority ?? 0),
      extraConfig: (row.extra_config as Record<string, unknown>) ?? {},
      updatedAt: String(row.updated_at),
    }));

    return reply.code(200).send({ credentials });
  });

  app.post("/api/admin/credentials", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "credentials:write");
    if (!ctx) return;

    const parsed = adminCreateCredentialRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    const secret = deps.dynamicModelsService.getMasterSecret();
    const encrypted = encryptSecret(parsed.data.apiKey, secret);
    const keyHint = maskApiKey(parsed.data.apiKey);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("provider_credentials")
      .insert({
        provider: parsed.data.provider.toLowerCase(),
        label: parsed.data.label,
        base_url: parsed.data.baseUrl ?? null,
        encrypted_api_key: encrypted,
        key_hint: keyHint,
        is_active: parsed.data.isActive,
        priority: parsed.data.priority,
        extra_config: parsed.data.extraConfig,
        created_by: ctx.user.id,
      })
      .select("id, provider, label, base_url, key_hint, is_active, priority, extra_config, updated_at")
      .single();

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "credential_create_failed", message: error.message } });
    }

    deps.dynamicModelsService.invalidateCache();
    await deps.dynamicModelsService.syncRuntimeProviders();

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "credentials.create",
      targetType: "provider_credential",
      targetId: String(data.id),
      afterState: {
        provider: parsed.data.provider,
        label: parsed.data.label,
        keyHint,
        baseUrl: parsed.data.baseUrl ?? null,
      },
      ipAddress: ctx.ipAddress,
    });

    return reply.code(201).send({ credential: data });
  });

  app.patch<{ Params: { id: string } }>(
    "/api/admin/credentials/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "credentials:write");
      if (!ctx) return;

      const parsed = adminUpdateCredentialRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: { code: "validation_error", message: parsed.error.message } });
      }

      const patch: Record<string, unknown> = {};
      if (parsed.data.label !== undefined) patch.label = parsed.data.label;
      if (parsed.data.baseUrl !== undefined) patch.base_url = parsed.data.baseUrl;
      if (parsed.data.isActive !== undefined) patch.is_active = parsed.data.isActive;
      if (parsed.data.priority !== undefined) patch.priority = parsed.data.priority;
      if (parsed.data.extraConfig !== undefined) patch.extra_config = parsed.data.extraConfig;
      if (parsed.data.apiKey) {
        const secret = deps.dynamicModelsService.getMasterSecret();
        patch.encrypted_api_key = encryptSecret(parsed.data.apiKey, secret);
        patch.key_hint = maskApiKey(parsed.data.apiKey);
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("provider_credentials")
        .update(patch)
        .eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "credential_update_failed", message: error.message } });
      }

      deps.dynamicModelsService.invalidateCache();
      await deps.dynamicModelsService.syncRuntimeProviders();

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "credentials.update",
        targetType: "provider_credential",
        targetId: request.params.id,
        afterState: { ...patch, encrypted_api_key: patch.encrypted_api_key ? "[REDACTED]" : undefined },
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/admin/credentials/:id",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "credentials:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("provider_credentials")
        .delete()
        .eq("id", request.params.id);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "credential_delete_failed", message: error.message } });
      }

      deps.dynamicModelsService.invalidateCache();
      await deps.dynamicModelsService.syncRuntimeProviders();

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "credentials.delete",
        targetType: "provider_credential",
        targetId: request.params.id,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // ── 3. Background Jobs & Queue Monitoring ─────────────────────────────────
  app.get("/api/admin/jobs", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "jobs:read");
    if (!ctx) return;

    const q = request.query as { status?: string; jobType?: string; limit?: string };
    const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    let query = db
      .from("background_jobs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (q.status && q.status !== "all") query = query.eq("status", q.status);
    if (q.jobType && q.jobType !== "all") query = query.eq("job_type", q.jobType);

    const { data, error } = await query;
    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "jobs_query_failed", message: error.message } });
    }

    return reply.code(200).send({ jobs: data ?? [] });
  });

  app.post<{ Params: { jobId: string } }>(
    "/api/admin/jobs/:jobId/cancel",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "jobs:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { error } = await db
        .from("background_jobs")
        .update({
          status: "canceled",
          error_message: `Canceled by admin (${ctx.user.email})`,
        })
        .eq("id", request.params.jobId)
        .in("status", ["queued", "running"]);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "job_cancel_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "jobs.cancel",
        targetType: "background_job",
        targetId: request.params.jobId,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // ── 4. System Settings, Roles & Audit Logs ────────────────────────────────
  app.get("/api/admin/system/settings", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "system:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("system_settings")
      .select("*")
      .order("key", { ascending: true });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "settings_query_failed", message: error.message } });
    }

    return reply.code(200).send({ settings: data ?? [] });
  });

  app.put<{ Params: { key: string } }>(
    "/api/admin/system/settings/:key",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "system:write");
      if (!ctx) return;

      const body = request.body as { value: unknown; description?: string };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data: before } = await db
        .from("system_settings")
        .select("value")
        .eq("key", request.params.key)
        .maybeSingle();

      const { error } = await db.from("system_settings").upsert(
        {
          key: request.params.key,
          value: body.value,
          description: body.description,
          updated_by: ctx.user.id,
        },
        { onConflict: "key" },
      );

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "settings_save_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "system.update_setting",
        targetType: "system_setting",
        targetId: request.params.key,
        beforeState: before?.value ?? null,
        afterState: body.value,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  app.get("/api/admin/system/audit-logs", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "audit:read");
    if (!ctx) return;

    const q = request.query as { action?: string; limit?: string };
    const limit = Math.min(Math.max(Number(q.limit) || 80, 1), 300);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    let query = db
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (q.action?.trim()) {
      query = query.ilike("action", `%${q.action.trim()}%`);
    }

    const { data, error } = await query;
    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "audit_query_failed", message: error.message } });
    }

    const logs = (data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      actorUserId: String(row.actor_user_id),
      actorEmail: row.actor_email ? String(row.actor_email) : null,
      actorRole: String(row.actor_role),
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: row.target_id ? String(row.target_id) : null,
      beforeState: row.before_state ?? null,
      afterState: row.after_state ?? null,
      reason: row.reason ? String(row.reason) : null,
      ipAddress: row.ip_address ? String(row.ip_address) : null,
      createdAt: String(row.created_at),
    }));

    return reply.code(200).send({ logs });
  });
}
