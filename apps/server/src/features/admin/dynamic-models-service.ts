import type { ModelCatalogItem } from "@loomic/shared";

import type { ServerEnv } from "../../config/env.js";
import { registerAllProviders } from "../../generation/providers/register-all.js";
import type { AdminSupabaseClient } from "../../supabase/admin.js";
import { decryptSecret } from "./crypto.js";

const CACHE_TTL_MS = 30_000;

export type DynamicModelsService = {
  getEnabledCatalog(capability?: "llm" | "image" | "video"): Promise<ModelCatalogItem[]>;
  syncRuntimeProviders(): Promise<void>;
  invalidateCache(): void;
  getMasterSecret(): string;
};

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

  async function loadCatalogFromDb(): Promise<ModelCatalogItem[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const { data, error } = await db
      .from("model_catalog")
      .select("*")
      .eq("is_enabled", true)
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
        const baseUrl = row.base_url ? String(row.base_url) : undefined;
        const extra = (row.extra_config as Record<string, unknown>) ?? {};

        switch (provider) {
          case "openai":
            mergedEnv.openAIApiKey = apiKey;
            if (baseUrl) mergedEnv.openAIApiBase = baseUrl;
            break;
          case "google":
            mergedEnv.googleApiKey = apiKey;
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
    } catch (err) {
      console.warn("[dynamic-models] Provider sync skipped:", err);
    }
  }

  return {
    async getEnabledCatalog(capability) {
      const now = Date.now();
      if (!cachedCatalog || now > cachedCatalog.expiresAt) {
        const items = await loadCatalogFromDb();
        cachedCatalog = { items, expiresAt: now + CACHE_TTL_MS };
      }
      if (now - lastProviderSyncAt > CACHE_TTL_MS) {
        void syncRuntimeProviders();
      }
      return capability
        ? cachedCatalog.items.filter((m) => m.capability === capability)
        : cachedCatalog.items;
    },
    syncRuntimeProviders,
    invalidateCache() {
      cachedCatalog = null;
      lastProviderSyncAt = 0;
    },
    getMasterSecret,
  };
}
