// @credits-system — Credit API routes: balance, transactions, daily claim, admin plan override
import type { FastifyInstance, FastifyReply } from "fastify";

import {
  PLAN_CONFIGS,
  billingPeriodSchema,
  creditBalanceResponseSchema,
  creditTransactionsResponseSchema,
  dailyCheckInResponseSchema,
  setPlanRequestSchema,
  subscriptionPlanSchema,
  applicationErrorResponseSchema,
  unauthenticatedErrorResponseSchema,
  type BillingPeriod,
  type SubscriptionPlan,
} from "@loomic/shared";

import {
  CreditServiceError,
  type CreditService,
} from "../features/credits/credit-service.js";
import { loadCreditPackages } from "../features/payments/credit-packages.js";
import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import type { AdminSupabaseClient } from "../supabase/admin.js";
import type { RequestAuthenticator } from "../supabase/user.js";

const DEFAULT_SHOP_URL = "https://www.16688.com.cn/shop/S222998";

// Pricing aligned with 1 CNY = 10 credits (membership unlocks tiers/resolutions/concurrency;
// actual generations consume credits per call with ~30% margin over gateway cost).
const DEFAULT_PLAN_CREDIT_PRICES: Record<
  Exclude<SubscriptionPlan, "free">,
  { monthly: number; yearly: number }
> = {
  starter: { monthly: 99, yearly: 990 },
  pro: { monthly: 299, yearly: 2990 },
  ultra: { monthly: 699, yearly: 6990 },
  business: { monthly: 1990, yearly: 19900 },
};

async function loadPurchaseConfig(getAdminClient?: () => AdminSupabaseClient) {
  let shopUrl = DEFAULT_SHOP_URL;
  let planCreditPrices = DEFAULT_PLAN_CREDIT_PRICES;

  if (getAdminClient) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = getAdminClient() as any;
      const { data } = await db
        .from("system_settings")
        .select("key, value")
        .in("key", ["billing.shop_url", "billing.plan_credit_prices"]);
      if (Array.isArray(data)) {
        for (const row of data) {
          if (row.key === "billing.shop_url" && typeof row.value === "string" && row.value.trim()) {
            shopUrl = row.value.trim();
          }
          if (row.key === "billing.plan_credit_prices" && row.value && typeof row.value === "object") {
            planCreditPrices = { ...DEFAULT_PLAN_CREDIT_PRICES, ...row.value };
          }
        }
      }
    } catch {
      // Fall back to defaults
    }
  }
  return { shopUrl, planCreditPrices };
}

export async function registerCreditRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    creditService: CreditService;
    viewerService: ViewerService;
    getAdminClient?: () => AdminSupabaseClient;
    isAlipayEnabled?: () => boolean;
  },
) {
  // GET /api/credits/purchase-config — public shop URL, packages & points-based membership pricing
  app.get("/api/credits/purchase-config", async (_request, reply) => {
    const cfg = await loadPurchaseConfig(options.getAdminClient);
    const packages = await loadCreditPackages(options.getAdminClient);
    const alipayEnabled = options.isAlipayEnabled?.() ?? false;
    return reply.code(200).send({
      ...cfg,
      packages,
      alipayEnabled,
      defaultChannel: alipayEnabled ? "alipay" : "shop16688",
    });
  });

  // POST /api/credits/upgrade-plan — purchase / upgrade membership using credit balance
  app.post("/api/credits/upgrade-plan", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const body = (request.body ?? {}) as { plan?: string; billingPeriod?: string };
      const planParsed = subscriptionPlanSchema.safeParse(body.plan);
      const periodParsed = billingPeriodSchema.safeParse(body.billingPeriod ?? "monthly");

      if (!planParsed.success || !periodParsed.success || planParsed.data === "free") {
        return reply.code(400).send(
          applicationErrorResponseSchema.parse({
            error: {
              code: "invalid_request",
              message: "请选择有效的会员套餐（starter / pro / ultra / business）与计费周期。",
            },
          }),
        );
      }

      const targetPlan = planParsed.data as Exclude<SubscriptionPlan, "free">;
      const billingPeriod = periodParsed.data as BillingPeriod;
      const { planCreditPrices } = await loadPurchaseConfig(options.getAdminClient);
      const requiredCredits = planCreditPrices[targetPlan]?.[billingPeriod];
      if (!requiredCredits || requiredCredits <= 0) {
        return reply.code(400).send(
          applicationErrorResponseSchema.parse({
            error: { code: "invalid_plan_price", message: "该套餐暂未开放积分开通。" },
          }),
        );
      }

      const viewer = await options.viewerService.ensureViewer(user);
      const workspaceId = viewer.workspace.id;
      const balance = await options.creditService.getBalance(workspaceId);

      if (balance.balance < requiredCredits) {
        return reply.code(402).send({
          error: {
            code: "insufficient_credits",
            message: `积分不足：开通该套餐需要 ${requiredCredits.toLocaleString()} 积分，当前余额仅 ${balance.balance.toLocaleString()} 积分。`,
            currentBalance: balance.balance,
            requiredAmount: requiredCredits,
          },
        });
      }

      const periodLabel = billingPeriod === "yearly" ? "年付" : "月付";
      await options.creditService.deductCredits(
        workspaceId,
        user.id,
        requiredCredits,
        undefined,
        `积分开通会员：${targetPlan.toUpperCase()} (${periodLabel})`,
      );

      // Update subscription plan & expiration date
      const nowIso = new Date().toISOString();
      const days = billingPeriod === "yearly" ? 365 : 30;
      const periodEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

      if (options.getAdminClient) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = options.getAdminClient() as any;
        const { data: existingSub } = await db
          .from("subscriptions")
          .select("id")
          .eq("workspace_id", workspaceId)
          .maybeSingle();

        const subPayload = {
          plan: targetPlan,
          billing_period: billingPeriod,
          current_period_start: nowIso,
          current_period_end: periodEnd,
          canceled_at: null,
        };

        const { error: subErr } = existingSub
          ? await db
              .from("subscriptions")
              .update(subPayload)
              .eq("workspace_id", workspaceId)
          : await db
              .from("subscriptions")
              .insert({
                id: crypto.randomUUID(),
                workspace_id: workspaceId,
                ...subPayload,
              });

        if (subErr) {
          throw new CreditServiceError(
            "credit_plan_update_failed",
            `更新订阅方案失败: ${subErr.message}`,
            500,
          );
        }
      } else {
        await options.creditService.updatePlan(workspaceId, targetPlan);
      }

      const updated = await options.creditService.getBalance(workspaceId);
      return reply.code(200).send({
        ok: true,
        plan: targetPlan,
        billingPeriod,
        creditsSpent: requiredCredits,
        newBalance: updated.balance,
        currentPeriodEnd: periodEnd,
      });
    } catch (error) {
      return sendCreditError(error, reply, "credit_plan_update_failed");
    }
  });
  // GET /api/credits — balance info
  app.get("/api/credits", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const viewer = await options.viewerService.ensureViewer(user);
      const balance = await options.creditService.getBalance(
        viewer.workspace.id,
      );
      const config = PLAN_CONFIGS[balance.plan];

      return reply.code(200).send(
        creditBalanceResponseSchema.parse({
          balance: balance.balance,
          plan: balance.plan,
          dailyClaimed: balance.dailyClaimed,
          dailyCheckIn: {
            claimed: balance.dailyClaimed,
            amount: balance.dailyCheckInAmount,
          },
          limits: {
            maxConcurrentJobs: config.maxConcurrentJobs,
            maxResolution: config.maxResolution,
            monthlyCredits: config.monthlyCredits,
            dailyCredits: config.dailyCredits,
          },
        }),
      );
    } catch (error) {
      return sendCreditError(error, reply, "credit_query_failed");
    }
  });

  // GET /api/credits/transactions — recent transactions
  app.get("/api/credits/transactions", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const viewer = await options.viewerService.ensureViewer(user);
      const query = request.query as { limit?: string };
      const limit = query.limit ? Math.min(parseInt(query.limit, 10), 100) : 20;

      const transactions = await options.creditService.getTransactions(
        viewer.workspace.id,
        limit,
      );

      return reply.code(200).send(
        creditTransactionsResponseSchema.parse({ transactions }),
      );
    } catch (error) {
      return sendCreditError(error, reply, "credit_query_failed");
    }
  });

  // POST /api/credits/daily-check-in — one random check-in reward per day (1–10 credits)
  app.post("/api/credits/daily-check-in", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const viewer = await options.viewerService.ensureViewer(user);
      const result = await options.creditService.dailyCheckIn(
        viewer.workspace.id,
      );

      return reply.code(200).send(
        dailyCheckInResponseSchema.parse({
          success: result.success,
          alreadyCheckedIn: result.alreadyCheckedIn,
          amount: result.amount,
          balance: result.balance,
          ...(result.requiresUpgrade ? { requiresUpgrade: true } : {}),
          ...(result.message ? { message: result.message } : {}),
        }),
      );
    } catch (error) {
      return sendCreditError(error, reply, "credit_claim_failed");
    }
  });

  // POST /api/credits/admin/set-plan — dev-only plan change
  app.post("/api/credits/admin/set-plan", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthenticated(reply);

      const body = setPlanRequestSchema.parse(request.body);
      const viewer = await options.viewerService.ensureViewer(user);

      await options.creditService.updatePlan(viewer.workspace.id, body.plan);

      // Return refreshed balance info
      const balance = await options.creditService.getBalance(
        viewer.workspace.id,
      );
      const config = PLAN_CONFIGS[balance.plan];

      return reply.code(200).send(
        creditBalanceResponseSchema.parse({
          balance: balance.balance,
          plan: balance.plan,
          dailyClaimed: balance.dailyClaimed,
          dailyCheckIn: {
            claimed: balance.dailyClaimed,
            amount: balance.dailyCheckInAmount,
          },
          limits: {
            maxConcurrentJobs: config.maxConcurrentJobs,
            maxResolution: config.maxResolution,
            monthlyCredits: config.monthlyCredits,
            dailyCredits: config.dailyCredits,
          },
        }),
      );
    } catch (error) {
      if (isZodError(error)) {
        return reply
          .code(400)
          .send({ issues: error.issues, message: "Invalid request body" });
      }
      return sendCreditError(error, reply, "credit_plan_update_failed");
    }
  });
}

// ── Helpers ──────────────────────────────────────────────────

function sendUnauthenticated(reply: FastifyReply) {
  return reply.code(401).send(
    unauthenticatedErrorResponseSchema.parse({
      error: {
        code: "unauthorized",
        message: "Missing or invalid bearer token.",
      },
    }),
  );
}

type CreditErrorFallbackCode =
  | "credit_query_failed"
  | "credit_claim_failed"
  | "credit_deduct_failed"
  | "credit_refund_failed"
  | "credit_plan_update_failed";

function sendCreditError(
  error: unknown,
  reply: FastifyReply,
  fallbackCode: CreditErrorFallbackCode,
) {
  if (error instanceof CreditServiceError) {
    return reply.code(error.statusCode).send(
      applicationErrorResponseSchema.parse({
        error: { code: error.code, message: error.message },
      }),
    );
  }
  return reply.code(500).send(
    applicationErrorResponseSchema.parse({
      error: {
        code: fallbackCode,
        message: "An unexpected error occurred.",
      },
    }),
  );
}

function isZodError(
  error: unknown,
): error is { issues: unknown[]; name: string } {
  return (
    error instanceof Error &&
    error.name === "ZodError" &&
    "issues" in error &&
    Array.isArray(error.issues)
  );
}
