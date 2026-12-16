// @credits-system — Tier enforcement: model access, resolution limits, concurrency guards per plan
import type {
  BackgroundJobType,
  BillingErrorCode,
  ImageQualityLevel,
  SubscriptionPlan,
  VideoResolution,
} from "@loomic/shared";
import {
  canAccessModel,
  canUseResolution,
  canUseVideoResolution,
  getImageCreditCost,
  getVideoCreditCost,
  PLAN_CONFIGS,
} from "@loomic/shared";

import type { AdminSupabaseClient } from "../../supabase/admin.js";
import { getActiveDynamicModelsService } from "../admin/dynamic-models-service.js";

const PLAN_RANK: Record<string, number> = {
  free: 0,
  starter: 1,
  pro: 2,
  ultra: 3,
  business: 4,
};

// ── Error ────────────────────────────────────────────────────

export type TierGuardErrorCode = Exclude<BillingErrorCode, "insufficient_credits">;

export class TierGuardError extends Error {
  readonly statusCode: number;
  readonly code: TierGuardErrorCode;

  constructor(
    code: TierGuardError["code"],
    message: string,
    statusCode: number,
  ) {
    super(message);
    this.name = "TierGuardError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// ── Types ────────────────────────────────────────────────────

export type TierGuard = {
  checkModelAccess(plan: SubscriptionPlan, modelId: string): void;
  checkResolution(plan: SubscriptionPlan, quality: ImageQualityLevel): void;
  checkVideoResolution(plan: SubscriptionPlan, resolution: VideoResolution): void;
  checkConcurrency(
    workspaceId: string,
    plan: SubscriptionPlan,
  ): Promise<void>;
  calculateCreditCost(
    modelId: string,
    jobType: BackgroundJobType,
    params?: { quality?: ImageQualityLevel; duration?: number; resolution?: VideoResolution },
  ): number;
};

// ── Factory ──────────────────────────────────────────────────

export function createTierGuard(options: {
  getAdminClient: () => AdminSupabaseClient;
}): TierGuard {
  return {
    checkModelAccess(plan, modelId) {
      const dynamicItem = getActiveDynamicModelsService()
        ?.getCachedEnabledCatalog()
        .find((m) => m.id === modelId);
      if (dynamicItem) {
        if ((PLAN_RANK[plan] ?? 0) < (PLAN_RANK[dynamicItem.minPlan] ?? 0)) {
          throw new TierGuardError(
            "model_not_accessible",
            `Your ${plan} plan does not have access to model "${modelId}". Please upgrade your plan.`,
            403,
          );
        }
        return;
      }
      if (!canAccessModel(plan, modelId)) {
        throw new TierGuardError(
          "model_not_accessible",
          `Your ${plan} plan does not have access to model "${modelId}". Please upgrade your plan.`,
          403,
        );
      }
    },

    checkResolution(plan, quality) {
      if (!canUseResolution(plan, quality)) {
        throw new TierGuardError(
          "resolution_not_allowed",
          `Your ${plan} plan does not allow "${quality}" image quality. Maximum allowed: "${PLAN_CONFIGS[plan].maxResolution}". Please upgrade your plan.`,
          403,
        );
      }
    },

    checkVideoResolution(plan, resolution) {
      if (!canUseVideoResolution(plan, resolution)) {
        throw new TierGuardError(
          "resolution_not_allowed",
          `Your ${plan} plan does not allow "${resolution}" video resolution. Maximum allowed: "${PLAN_CONFIGS[plan].maxVideoResolution}". Please upgrade your plan.`,
          403,
        );
      }
    },

    async checkConcurrency(workspaceId, plan) {
      const admin = options.getAdminClient();
      const maxConcurrent = PLAN_CONFIGS[plan].maxConcurrentJobs;

      const { count, error } = await admin
        .from("background_jobs")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .in("status", ["queued", "running"]);

      if (error) {
        // Log but don't block — fail open on query errors
        console.error(
          "[tier-guard] Failed to check concurrency:",
          error.message,
        );
        return;
      }

      const activeCount = count ?? 0;
      if (activeCount >= maxConcurrent) {
        throw new TierGuardError(
          "concurrency_limit",
          `Concurrent job limit reached (${activeCount}/${maxConcurrent}). Wait for a job to finish or upgrade your plan.`,
          429,
        );
      }
    },

    calculateCreditCost(modelId, jobType, params) {
      const dynamicItem = getActiveDynamicModelsService()
        ?.getCachedEnabledCatalog()
        .find((m) => m.id === modelId);
      if (dynamicItem) {
        const cfg = (dynamicItem.config ?? {}) as {
          billingMode?: "per_second" | "per_call";
          resolutionRates?: Record<string, number>;
        };
        const rates = cfg.resolutionRates;
        if (jobType === "video_generation" && rates && typeof rates === "object") {
          const resKey = String(params?.resolution ?? "720p").toLowerCase();
          const unitRate =
            (typeof rates[resKey] === "number" ? rates[resKey] : undefined) ??
            (resKey === "1080p" && typeof rates["2k"] === "number" ? rates["2k"] : undefined) ??
            (resKey === "2k" && typeof rates["1080p"] === "number" ? rates["1080p"] : undefined) ??
            (typeof rates["720p"] === "number" ? rates["720p"] : undefined) ??
            dynamicItem.creditCost;
          if (cfg.billingMode === "per_second") {
            const duration = Math.max(1, Number(params?.duration ?? 5));
            return Math.ceil(unitRate * duration);
          }
          return Math.ceil(unitRate);
        }
        if (jobType === "video_generation" && cfg.billingMode === "per_second") {
          const duration = Math.max(1, Number(params?.duration ?? 5));
          return Math.ceil(dynamicItem.creditCost * duration);
        }
        return dynamicItem.creditCost;
      }
      if (jobType === "image_generation") {
        const quality: ImageQualityLevel = params?.quality ?? "hd";
        return getImageCreditCost(modelId, quality);
      }
      // video_generation
      return getVideoCreditCost(modelId, params?.duration, params?.resolution);
    },
  };
}
