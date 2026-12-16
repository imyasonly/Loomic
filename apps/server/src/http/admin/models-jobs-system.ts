import type { FastifyInstance } from "fastify";
import {
  adminCreateCredentialRequestSchema,
  adminUpdateCredentialRequestSchema,
  adminUpsertModelRequestSchema,
} from "@loomic/shared";

import { writeAuditLog } from "../../features/admin/admin-auth.js";
import { decryptSecret, encryptSecret, maskApiKey } from "../../features/admin/crypto.js";
import type { DynamicModelsService } from "../../features/admin/dynamic-models-service.js";
import type { AdminRouteDeps } from "./dashboard-users.js";

const DEFAULT_SEED_MODELS = [
  {
    id: "google:gemini-3-flash-preview",
    capability: "llm",
    provider: "google",
    display_name: "Gemini 3 Flash",
    description: "高速多模态智能体对话模型",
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
    description: "深度推理多模态智能体模型",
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
    description: "OpenAI 旗舰代码与设计推理模型",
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
    description: "OpenAI 全能多模态对话模型",
    credit_cost: 0,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 40,
  },
  {
    id: "google-official/gemini-3-pro-image-preview",
    capability: "image",
    provider: "google",
    display_name: "Nano Banana Pro",
    description: "Google Gemini 3 Pro 生图与编辑，最高 4K 分辨率",
    credit_cost: 15,
    min_plan: "free",
    is_enabled: true,
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "google-official/gemini-3.1-flash-image-preview",
    capability: "image",
    provider: "google",
    display_name: "Nano Banana 2",
    description: "Google Gemini 3.1 高速生图与多图编辑",
    credit_cost: 10,
    min_plan: "free",
    is_enabled: true,
    is_featured: true,
    sort_order: 20,
  },
  {
    id: "google-official/gemini-2.5-flash-image",
    capability: "image",
    provider: "google",
    display_name: "Nano Banana",
    description: "Google Gemini 2.5 原生生图，速度与质量均衡",
    credit_cost: 8,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 30,
  },
  {
    id: "openai/gpt-image-1",
    capability: "image",
    provider: "openai",
    display_name: "GPT Image 1",
    description: "OpenAI 精准文字与海报排版生图",
    credit_cost: 15,
    min_plan: "starter",
    is_enabled: true,
    is_featured: false,
    sort_order: 40,
  },
  {
    id: "black-forest-labs/flux-kontext-pro",
    capability: "image",
    provider: "replicate",
    display_name: "Flux Kontext Pro",
    description: "上下文感知图像编辑与生成",
    credit_cost: 12,
    min_plan: "free",
    is_enabled: true,
    is_featured: false,
    sort_order: 50,
  },
  {
    id: "google-official/veo-3.1-generate-preview",
    capability: "video",
    provider: "google",
    display_name: "Google Veo 3.1",
    description: "支持原生音频的电影级视频生成",
    credit_cost: 60,
    min_plan: "pro",
    is_enabled: true,
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "kwaivgi/kling-v2.0",
    capability: "video",
    provider: "replicate",
    display_name: "Kling v2.0",
    description: "商业动效与产品展示视频生成",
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

  // One-click connectivity test for an encrypted provider/relay credential
  app.post<{ Params: { id: string } }>(
    "/api/admin/credentials/:id/test",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "credentials:read");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data: cred, error } = await db
        .from("provider_credentials")
        .select("id, provider, label, base_url, encrypted_api_key")
        .eq("id", request.params.id)
        .maybeSingle();

      if (error || !cred) {
        return reply
          .code(404)
          .send({ error: { code: "credential_not_found", message: "未找到该凭证" } });
      }

      let apiKey: string;
      try {
        apiKey = decryptSecret(
          String(cred.encrypted_api_key),
          deps.dynamicModelsService.getMasterSecret(),
        );
      } catch {
        return reply.code(200).send({
          ok: false,
          status: 0,
          latencyMs: 0,
          message: "凭证解密失败，请重新保存 API Key",
        });
      }

      const provider = String(cred.provider).toLowerCase();
      const rawBase = cred.base_url ? String(cred.base_url).trim().replace(/\/+$/, "") : "";
      let testUrl = "";
      const headers: Record<string, string> = {};

      if (rawBase) {
        // Custom relay / Change2Pro gateway: always probe OpenAI-compatible /v1/models first
        const v1Base = rawBase.endsWith("/v1") ? rawBase : `${rawBase}/v1`;
        testUrl = `${v1Base}/models`;
        headers.Authorization = `Bearer ${apiKey}`;
        if (provider === "google") headers["x-goog-api-key"] = apiKey;
      } else if (provider === "google") {
        testUrl = "https://generativelanguage.googleapis.com/v1beta/models";
        headers["x-goog-api-key"] = apiKey;
      } else if (provider === "volces") {
        testUrl = "https://ark.cn-beijing.volces.com/api/v3/models";
        headers.Authorization = `Bearer ${apiKey}`;
      } else if (provider === "metaso") {
        testUrl = "https://api.minimaxi.com/v1/models";
        headers.Authorization = `Bearer ${apiKey}`;
      } else if (provider === "replicate") {
        testUrl = "https://api.replicate.com/v1/account";
        headers.Authorization = `Bearer ${apiKey}`;
      } else {
        testUrl = "https://api.openai.com/v1/models";
        headers.Authorization = `Bearer ${apiKey}`;
      }

      const t0 = Date.now();
      try {
        const res = await fetch(testUrl, {
          method: "GET",
          headers,
          signal: AbortSignal.timeout(10_000),
        });
        const latencyMs = Date.now() - t0;
        if (res.ok) {
          const json = (await res.json().catch(() => null)) as
            | { data?: Array<{ id?: string }>; models?: Array<{ name?: string }> }
            | null;
          const discoveredModels = Array.isArray(json?.data)
            ? json.data.map((m) => String(m.id ?? "")).filter(Boolean)
            : Array.isArray(json?.models)
              ? json.models.map((m) => String(m.name ?? "").replace(/^models\//, "")).filter(Boolean)
              : [];
          return reply.code(200).send({
            ok: true,
            status: res.status,
            latencyMs,
            models: discoveredModels.slice(0, 60),
            message:
              discoveredModels.length > 0
                ? `连接成功 (${latencyMs}ms) · 发现 ${discoveredModels.length} 个可用模型`
                : `连接成功 (HTTP ${res.status}, ${latencyMs}ms)`,
          });
        }
        const errText = (await res.text().catch(() => "")).slice(0, 180);
        return reply.code(200).send({
          ok: false,
          status: res.status,
          latencyMs,
          message: `HTTP ${res.status}${errText ? `: ${errText}` : ""}`,
        });
      } catch (err) {
        const latencyMs = Date.now() - t0;
        return reply.code(200).send({
          ok: false,
          status: 0,
          latencyMs,
          message: err instanceof Error ? err.message : "连接超时或网络不可达",
        });
      }
    },
  );

  // Auto-discover & import all models exposed by a gateway/relay credential's GET /v1/models
  app.post<{ Params: { id: string } }>(
    "/api/admin/credentials/:id/import-models",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "models:write");
      if (!ctx) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data: cred, error } = await db
        .from("provider_credentials")
        .select("id, provider, label, base_url, encrypted_api_key")
        .eq("id", request.params.id)
        .maybeSingle();

      if (error || !cred) {
        return reply
          .code(404)
          .send({ error: { code: "credential_not_found", message: "未找到该凭证" } });
      }

      let apiKey: string;
      try {
        apiKey = decryptSecret(
          String(cred.encrypted_api_key),
          deps.dynamicModelsService.getMasterSecret(),
        );
      } catch {
        return reply
          .code(400)
          .send({ error: { code: "decrypt_failed", message: "凭证解密失败，请重新保存 API Key" } });
      }

      const rawBase = cred.base_url
        ? String(cred.base_url).trim().replace(/\/+$/, "")
        : "https://api.openai.com";
      const v1Base = rawBase.endsWith("/v1") ? rawBase : `${rawBase}/v1`;

      let modelIds: string[] = [];
      try {
        const res = await fetch(`${v1Base}/models`, {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          const text = (await res.text().catch(() => "")).slice(0, 200);
          return reply.code(400).send({
            error: {
              code: "models_fetch_failed",
              message: `拉取网关模型列表失败 (HTTP ${res.status}): ${text}`,
            },
          });
        }
        const json = (await res.json()) as { data?: Array<{ id?: string }> };
        modelIds = (json.data ?? []).map((m) => String(m.id ?? "").trim()).filter(Boolean);
      } catch (err) {
        return reply.code(400).send({
          error: {
            code: "models_fetch_failed",
            message: err instanceof Error ? err.message : "连接网关超时",
          },
        });
      }

      if (modelIds.length === 0) {
        return reply.code(200).send({ ok: true, count: 0, models: [] });
      }

      const rows = modelIds.map((id, idx) => {
        const lower = id.toLowerCase();
        const isVideo =
          lower.includes("video") ||
          lower.includes("seedance") ||
          lower.includes("minimax") ||
          lower.includes("veo") ||
          lower.includes("kling") ||
          lower.includes("sora");
        const isImage =
          !isVideo &&
          (lower.includes("image") ||
            lower.includes("banana") ||
            lower.includes("seedream") ||
            lower.includes("flux") ||
            lower.includes("imagen"));

        const capability: "llm" | "image" | "video" = isVideo
          ? "video"
          : isImage
            ? "image"
            : "llm";

        const apiProtocol = isVideo
          ? lower.startsWith("grok-")
            ? "grok-videos"
            : "c2p-videos"
          : isImage
            ? "openai-images"
            : "openai";

        const provider = lower.includes("banana") || lower.includes("gemini") || lower.includes("veo")
          ? "google"
          : lower.includes("seedream") || lower.includes("seedance")
            ? "volces"
            : lower.includes("minimax")
              ? "metaso"
              : lower.includes("grok")
                ? "custom"
                : String(cred.provider || "openai");

        // Auto-estimate credit cost at 1 CNY = 10 credits (~30% healthy margin over C2P gateway)
        const estimatedCost = isVideo
          ? lower.includes("seedance-2.5")
            ? 650
            : lower.includes("seedance-2.0")
              ? 300
              : lower.includes("minimax-h3-cheap")
                ? 180
                : lower.includes("grok-imagine-video-1.5")
                  ? 110
                  : lower.includes("grok-imagine-video")
                    ? 80
                    : 75
          : isImage
            ? lower.includes("seedream-v5.5") || lower.includes("seedream-v5-pro")
              ? 18
              : lower.includes("nano-banana-pro")
                ? 15
                : lower.includes("nano-banana") || lower.includes("sunburst")
                  ? 12
                  : lower.includes("flare") || lower.includes("grok-imagine-image-2.0") || lower.includes("grok-imagine-image-quality")
                    ? 10
                    : lower.includes("seedream-v5-lite")
                      ? 6
                      : 8
            : 0;

        return {
          id,
          capability,
          provider,
          display_name: id,
          description: `${cred.label} 渠道模型`,
          credit_cost: estimatedCost,
          min_plan: isVideo ? "pro" : isImage && estimatedCost >= 12 ? "starter" : "free",
          is_enabled: true,
          is_featured: false,
          sort_order: (idx + 1) * 10,
          config: {
            credentialId: String(cred.id),
            upstreamModel: id,
            apiProtocol,
          },
        };
      });

      const { error: upsertErr } = await db
        .from("model_catalog")
        .upsert(rows, { onConflict: "id" });

      if (upsertErr) {
        return reply.code(500).send({
          error: { code: "models_import_failed", message: upsertErr.message },
        });
      }

      deps.dynamicModelsService.invalidateCache();

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "credentials.import_models",
        targetType: "provider_credential",
        targetId: String(cred.id),
        afterState: { count: rows.length, models: modelIds },
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true, count: rows.length, models: modelIds });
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
