// @credits-system — Image model list with tier annotations, credit costs, and accessibility flags
import type { FastifyInstance } from "fastify";

import {
  canAccessModel,
  getImageCreditCost,
  MODEL_MIN_TIER,
  type SubscriptionPlan,
} from "@loomic/shared";

import type { DynamicModelsService } from "../features/admin/dynamic-models-service.js";
import type { CreditService } from "../features/credits/credit-service.js";
import { getAvailableImageModels } from "../generation/providers/registry.js";
import type { RequestAuthenticator } from "../supabase/user.js";
import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";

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

export async function registerImageModelRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    creditService: CreditService;
    viewerService: ViewerService;
    dynamicModelsService?: DynamicModelsService;
  },
) {
  app.get("/api/image-models", async (request, reply) => {
    const registered = getAvailableImageModels();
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

    // Prefer ops-managed dynamic catalog when present
    if (options.dynamicModelsService) {
      try {
        const dynamicImages = await options.dynamicModelsService.getEnabledCatalog("image");
        if (dynamicImages.length > 0) {
          const annotated = dynamicImages.map((m) => {
            const reg = registeredMap.get(m.id);
            return {
              id: m.id,
              displayName: m.displayName,
              description: m.description || reg?.description || "",
              iconUrl: reg?.iconUrl,
              provider: m.provider,
              accessible: canPlanAccessMinTier(userPlan, m.minPlan),
              creditCost: m.creditCost,
              minTier: m.minPlan,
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
      creditCost: getImageCreditCost(m.id, "hd"),
      minTier: MODEL_MIN_TIER[m.id] ?? "pro",
    }));

    return reply.code(200).send({ models: annotated });
  });
}
