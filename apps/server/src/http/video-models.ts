// @credits-system — Video model list with tier annotations, credit costs, and accessibility flags
import type { FastifyInstance } from "fastify";

import {
  MODEL_MIN_TIER,
  type SubscriptionPlan,
  canAccessModel,
  getVideoCreditCost,
} from "@loomic/shared";

import type { DynamicModelsService } from "../features/admin/dynamic-models-service.js";
import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import type { CreditService } from "../features/credits/credit-service.js";
import { getAvailableVideoModels } from "../generation/providers/registry.js";
import type { RequestAuthenticator } from "../supabase/user.js";

const PLAN_RANK: Record<string, number> = {
  free: 0,
  starter: 1,
  pro: 2,
  ultra: 3,
  business: 4,
};

function canPlanAccessMinTier(userPlan: SubscriptionPlan | null, minPlan: string): boolean {
  if (!userPlan) return false;
  return (PLAN_RANK[userPlan] ?? 0) >= (PLAN_RANK[minPlan] ?? 0);
}

export async function registerVideoModelRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    creditService: CreditService;
    viewerService: ViewerService;
    dynamicModelsService?: DynamicModelsService;
  },
) {
  app.get("/api/video-models", async (request, reply) => {
    const registered = getAvailableVideoModels();
    const registeredMap = new Map(registered.map((m) => [m.id, m]));

    // Try to authenticate — unauthenticated users still see models
    let userPlan: SubscriptionPlan | null = null;
    try {
      const user = await options.auth.authenticate(request);
      if (user) {
        const viewer = await options.viewerService.ensureViewer(user);
        const balance = await options.creditService.getBalance(
          viewer.workspace.id,
        );
        userPlan = balance.plan;
      }
    } catch {
      // Auth failure is non-fatal — just show models as inaccessible
    }

    if (options.dynamicModelsService) {
      try {
        const dynamicVideos = await options.dynamicModelsService.getEnabledCatalog("video");
        if (dynamicVideos.length > 0) {
          const annotated = dynamicVideos.map((m) => {
            const reg = registeredMap.get(m.id);
            const cfg = (m.config ?? {}) as {
              billingMode?: "per_second" | "per_call";
              resolutionRates?: Record<string, number>;
            };
            return {
              id: m.id,
              displayName: m.displayName,
              description: m.description || reg?.description || "",
              iconUrl: reg?.iconUrl,
              provider: m.provider,
              accessible: canPlanAccessMinTier(userPlan, m.minPlan),
              creditCost: m.creditCost,
              minTier: m.minPlan,
              billingMode: cfg.billingMode ?? "per_call",
              resolutionRates: cfg.resolutionRates,
              capabilities: reg?.capabilities,
              limits: reg?.limits,
              pricing: reg?.pricing,
            };
          });
          return reply.code(200).send({ models: annotated });
        }
      } catch {
        // Fallback to registered provider models
      }
    }

    const annotated = registered.map((m) => ({
      id: m.id,
      displayName: m.displayName,
      description: m.description,
      iconUrl: m.iconUrl,
      provider: m.provider,
      accessible: userPlan !== null && canAccessModel(userPlan, m.id),
      creditCost: getVideoCreditCost(m.id),
      minTier: MODEL_MIN_TIER[m.id] ?? "pro",
      capabilities: m.capabilities,
      limits: m.limits,
      pricing: m.pricing,
    }));

    return reply.code(200).send({ models: annotated });
  });
}
