import type { ModelCatalogItem } from "@loomic/shared";

import type { ServerEnv } from "../../config/env.js";
import { registerAllProviders } from "../../generation/providers/register-all.js";
import type { AdminSupabaseClient } from "../../supabase/admin.js";
import { decryptSecret } from "./crypto.js";

const CACHE_TTL_MS = 30_000;

export type ResolvedModelRoute = {
  modelId: string;
  provider: string;
  upstreamModel?: string;
  apiProtocol?: string;
  apiKey?: string;
  baseUrl?: string;
  credentialId?: string;
};

export type DynamicModelsService = {
  getEnabledCatalog(capability?: "llm" | "image" | "video"): Promise<ModelCatalogItem[]>;
  getCachedEnabledCatalog(capability?: "llm" | "image" | "video"): ModelCatalogItem[];
  getAllCatalog(): Promise<ModelCatalogItem[]>;
  resolveModelRoute(modelId: string): Promise<ResolvedModelRoute | null>;
  syncRuntimeProviders(): Promise<void>;
  invalidateCache(): void;
  getMasterSecret(): string;
};

let activeDynamicModelsService: DynamicModelsService | null = null;

export function getActiveDynamicModelsService(): DynamicModelsService | null {
  return activeDynamicModelsService;
}

export function createDynamicModelsService(options: {
  getAdminClient: () => AdminSupabaseClient;
  env: ServerEnv;
}): DynamicModelsService {
  let cachedCatalog: { items: ModelCatalogItem[]; expiresAt: number } | null = null;
  let lastProviderSyncAt = 0;

  const getMasterSecret = () =>
    options.env.adminCredentialSecret ??
    options.env.supabaseServiceRoleKey ??
    "loomic-dev-credential-secret";

  async function loadAllCatalogFromDb(): Promise<ModelCatalogItem[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const { data, error } = await db
      .from("model_catalog")
      .select("*")
      .order("sort_order", { ascending: true });

    if (error || !Array.isArray(data)) {
      return [];
    }

    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id),
      capability: row.capability as "llm" | "image" | "video",
      provider: String(row.provider),
      displayName: String(row.display_name),
      description: String(row.description ?? ""),
      creditCost: Number(row.credit_cost ?? 0),
      minPlan: (row.min_plan as ModelCatalogItem["minPlan"]) ?? "free",
      isEnabled: Boolean(row.is_enabled),
      isFeatured: Boolean(row.is_featured),
      sortOrder: Number(row.sort_order ?? 0),
      config: (row.config as Record<string, unknown>) ?? {},
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    }));
  }

  async function getAllCatalog(): Promise<ModelCatalogItem[]> {
    const now = Date.now();
    if (!cachedCatalog || now > cachedCatalog.expiresAt) {
      const items = await loadAllCatalogFromDb();
      cachedCatalog = { items, expiresAt: now + CACHE_TTL_MS };
    }
    if (now - lastProviderSyncAt > CACHE_TTL_MS) {
      void syncRuntimeProviders();
    }
    return cachedCatalog.items;
  }

  async function resolveModelRoute(modelId: string): Promise<ResolvedModelRoute | null> {
    try {
      const catalog = await getAllCatalog();
      const item = catalog.find((m) => m.id === modelId);
      if (!item) return null;

      const cfg = (item.config ?? {}) as Record<string, unknown>;
      const credentialId =
        typeof cfg.credentialId === "string" && cfg.credentialId.trim()
          ? cfg.credentialId.trim()
          : undefined;
      const upstreamModel =
        typeof cfg.upstreamModel === "string" && cfg.upstreamModel.trim()
          ? cfg.upstreamModel.trim()
          : undefined;
      const apiProtocol =
        typeof cfg.apiProtocol === "string" && cfg.apiProtocol.trim()
          ? cfg.apiProtocol.trim()
          : undefined;
      const modelBaseUrl =
        typeof cfg.baseUrl === "string" && cfg.baseUrl.trim()
          ? cfg.baseUrl.trim()
          : undefined;

      // No per-model override configured
      if (!credentialId && !upstreamModel && !apiProtocol && !modelBaseUrl) {
        return null;
      }

      let apiKey: string | undefined;
      let credBaseUrl: string | undefined;

      if (credentialId) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = options.getAdminClient() as any;
        const { data: cred } = await db
          .from("provider_credentials")
          .select("base_url, encrypted_api_key, is_active")
          .eq("id", credentialId)
          .maybeSingle();

        if (cred && cred.encrypted_api_key) {
          try {
            apiKey = decryptSecret(String(cred.encrypted_api_key), getMasterSecret());
            if (cred.base_url) credBaseUrl = String(cred.base_url);
          } catch (err) {
            console.warn(`[dynamic-models] Failed to decrypt credential ${credentialId}:`, err);
          }
        }
      }

      const resolvedBaseUrl = modelBaseUrl ?? credBaseUrl;
      return {
        modelId: item.id,
        provider: item.provider,
        ...(upstreamModel ? { upstreamModel } : {}),
        ...(apiProtocol ? { apiProtocol } : {}),
        ...(apiKey ? { apiKey } : {}),
        ...(resolvedBaseUrl ? { baseUrl: resolvedBaseUrl } : {}),
        ...(credentialId ? { credentialId } : {}),
      };
    } catch (err) {
      console.warn(`[dynamic-models] resolveModelRoute(${modelId}) failed:`, err);
      return null;
    }
  }

  async function syncRuntimeProviders(): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = options.getAdminClient() as any;
      const { data, error } = await db
        .from("provider_credentials")
        .select("provider, base_url, encrypted_api_key, is_active, priority, extra_config")
        .eq("is_active", true)
        .order("priority", { ascending: false });

      if (error || !Array.isArray(data) || data.length === 0) {
        return;
      }

      const secret = getMasterSecret();
      const mergedEnv: ServerEnv = { ...options.env };

      // Highest-priority active credential per provider wins
      const seen = new Set<string>();
      for (const row of data) {
        const provider = String(row.provider).toLowerCase();
        if (seen.has(provider)) continue;
        seen.add(provider);

        let apiKey: string;
        try {
          apiKey = decryptSecret(String(row.encrypted_api_key), secret);
        } catch {
          continue;
        }
        const baseUrl = row.base_url ? String(row.base_url).trim() : undefined;
        const extra = (row.extra_config as Record<string, unknown>) ?? {};

        switch (provider) {
          case "openai":
            mergedEnv.openAIApiKey = apiKey;
            process.env.OPENAI_API_KEY = apiKey;
            if (baseUrl) {
              mergedEnv.openAIApiBase = baseUrl;
              process.env.OPENAI_BASE_URL = baseUrl;
            }
            break;
          case "google":
            mergedEnv.googleApiKey = apiKey;
            process.env.GOOGLE_API_KEY = apiKey;
            if (baseUrl) {
              mergedEnv.googleApiBase = baseUrl;
              process.env.GOOGLE_API_BASE = baseUrl;
            }
            break;
          case "vertex":
            if (typeof extra.project === "string") mergedEnv.googleVertexProject = extra.project;
            if (typeof extra.location === "string") mergedEnv.googleVertexLocation = extra.location;
            if (typeof extra.videoLocation === "string") {
              mergedEnv.googleVertexVideoLocation = extra.videoLocation;
            }
            break;
          case "replicate":
            mergedEnv.replicateApiToken = apiKey;
            break;
          case "metaso":
            mergedEnv.metasoApiKey = apiKey;
            if (baseUrl) mergedEnv.metasoApiBase = baseUrl;
            break;
          case "volces":
            mergedEnv.volcesApiKey = apiKey;
            if (baseUrl) mergedEnv.volcesBaseUrl = baseUrl;
            break;
        }
      }

      registerAllProviders(mergedEnv);
      lastProviderSyncAt = Date.now();
      // Also warm catalog cache so synchronous tool builders & tierGuard have fresh data
      const items = await loadAllCatalogFromDb();
      cachedCatalog = { items, expiresAt: Date.now() + CACHE_TTL_MS };
    } catch (err) {
      console.warn("[dynamic-models] Provider sync skipped:", err);
    }
  }

  const service: DynamicModelsService = {
    async getEnabledCatalog(capability) {
      const items = await getAllCatalog();
      const enabled = items.filter((m) => m.isEnabled);
      return capability ? enabled.filter((m) => m.capability === capability) : enabled;
    },
    getCachedEnabledCatalog(capability) {
      const items = cachedCatalog?.items ?? [];
      const enabled = items.filter((m) => m.isEnabled);
      return capability ? enabled.filter((m) => m.capability === capability) : enabled;
    },
    getAllCatalog,
    resolveModelRoute,
    syncRuntimeProviders,
    invalidateCache() {
      cachedCatalog = null;
      lastProviderSyncAt = 0;
    },
    getMasterSecret,
  };

  activeDynamicModelsService = service;
  return service;
}
