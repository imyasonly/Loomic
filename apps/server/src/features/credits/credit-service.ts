// @credits-system — Core credit operations: balance queries, deductions, refunds, grants, plan updates
import type {
  BillingPeriod,
  CreditTransaction,
  DailyCheckInResponse,
  SubscriptionPlan,
} from "@loomic/shared";
import { PLAN_CONFIGS, rollDailyCheckInReward } from "@loomic/shared";

import type { AdminSupabaseClient } from "../../supabase/admin.js";

// ── Error ────────────────────────────────────────────────────

export class CreditServiceError extends Error {
  readonly statusCode: number;
  readonly code:
    | "insufficient_credits"
    | "credit_query_failed"
    | "credit_claim_failed"
    | "credit_deduct_failed"
    | "credit_refund_failed"
    | "credit_plan_update_failed";

  constructor(
    code: CreditServiceError["code"],
    message: string,
    statusCode: number,
  ) {
    super(message);
    this.name = "CreditServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// ── Types ────────────────────────────────────────────────────

export type BalanceInfo = {
  balance: number;
  plan: SubscriptionPlan;
  dailyClaimed: boolean;
  /** Credits granted by today's daily check-in, or null if not checked in yet. */
  dailyCheckInAmount: number | null;
};

export type SubscriptionInfo = {
  plan: SubscriptionPlan;
  billingPeriod: BillingPeriod | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  canceledAt: string | null;
};

export type CreditService = {
  getBalance(workspaceId: string): Promise<BalanceInfo>;
  deductCredits(
    workspaceId: string,
    userId: string,
    amount: number,
    jobId?: string,
    description?: string,
  ): Promise<string>;
  refundCredits(
    workspaceId: string,
    userId: string,
    amount: number,
    jobId: string,
    description?: string,
  ): Promise<string>;
  dailyCheckIn(workspaceId: string): Promise<DailyCheckInResponse>;
  getTransactions(
    workspaceId: string,
    limit?: number,
  ): Promise<CreditTransaction[]>;
  getSubscription(workspaceId: string): Promise<SubscriptionInfo>;
  updatePlan(workspaceId: string, plan: SubscriptionPlan): Promise<void>;
};

// ── Factory ──────────────────────────────────────────────────

export function createCreditService(options: {
  getAdminClient: () => AdminSupabaseClient;
}): CreditService {
  return {
    async getBalance(workspaceId) {
      const admin = options.getAdminClient();

      const [balanceResult, subscriptionResult, dailyClaimResult] =
        await Promise.all([
          admin
            .from("credit_balances")
            .select("balance")
            .eq("workspace_id", workspaceId)
            .maybeSingle(),
          admin
            .from("subscriptions")
            .select("plan")
            .eq("workspace_id", workspaceId)
            .maybeSingle(),
          admin
            .from("daily_credit_claims")
            .select("amount")
            .eq("workspace_id", workspaceId)
            .eq("claim_date", getCheckInDate())
            .maybeSingle(),
        ]);

      if (balanceResult.error || subscriptionResult.error) {
        throw new CreditServiceError(
          "credit_query_failed",
          "Failed to query credit balance.",
          500,
        );
      }

      const dailyCheckInAmount =
        dailyClaimResult.data?.amount != null
          ? Number(dailyClaimResult.data.amount)
          : null;

      return {
        balance: balanceResult.data?.balance ?? 0,
        plan: (subscriptionResult.data?.plan as SubscriptionPlan) ?? "free",
        dailyClaimed: dailyCheckInAmount !== null,
        dailyCheckInAmount,
      };
    },

    async deductCredits(workspaceId, userId, amount, jobId, description) {
      const admin = options.getAdminClient();

      const { data, error } = await admin.rpc("deduct_credits", {
        p_workspace_id: workspaceId,
        p_user_id: userId,
        p_amount: amount,
        p_job_id: (jobId ?? null) as string,
        p_description: (description ?? null) as string,
      });

      if (error) {
        if (error.message?.includes("INSUFFICIENT_CREDITS")) {
          throw new CreditServiceError(
            "insufficient_credits",
            "Not enough credits to perform this action.",
            402,
          );
        }
        throw new CreditServiceError(
          "credit_deduct_failed",
          `Failed to deduct credits: ${error.message}`,
          500,
        );
      }

      return data as string;
    },

    async refundCredits(workspaceId, userId, amount, jobId, description) {
      const admin = options.getAdminClient();

      const { data, error } = await admin.rpc("refund_credits", {
        p_workspace_id: workspaceId,
        p_user_id: userId,
        p_amount: amount,
        p_job_id: jobId ?? null,
        p_description: description ?? null,
      });

      if (error) {
        throw new CreditServiceError(
          "credit_refund_failed",
          `Failed to refund credits: ${error.message}`,
          500,
        );
      }

      return data as string;
    },

    async dailyCheckIn(workspaceId) {
      const admin = options.getAdminClient();

      // Daily check-in is a paid-membership perk (Starter and above).
      const { data: subscription, error: subscriptionError } = await admin
        .from("subscriptions")
        .select("plan")
        .eq("workspace_id", workspaceId)
        .maybeSingle();

      if (subscriptionError) {
        throw new CreditServiceError(
          "credit_claim_failed",
          `Failed to query subscription: ${subscriptionError.message}`,
          500,
        );
      }

      const plan = (subscription?.plan as SubscriptionPlan) ?? "free";
      if (plan === "free") {
        const { data: balanceRow } = await admin
          .from("credit_balances")
          .select("balance")
          .eq("workspace_id", workspaceId)
          .maybeSingle();

        return {
          success: false,
          alreadyCheckedIn: false,
          amount: null,
          balance: Number(balanceRow?.balance ?? 0),
          requiresUpgrade: true,
          message: "每日签到为 Starter 及以上会员专属权益，升级会员后即可参与。",
        };
      }

      const amount = rollDailyCheckInReward();
      const { data, error } = await admin.rpc("daily_check_in", {
        p_workspace_id: workspaceId,
        p_amount: amount,
        p_claim_date: getCheckInDate(),
      });

      if (error) {
        throw new CreditServiceError(
          "credit_claim_failed",
          `Failed to check in: ${error.message}`,
          500,
        );
      }

      const row = (Array.isArray(data) ? data[0] : data) as
        | { claimed?: boolean; amount?: number; balance?: number }
        | null;

      if (!row?.claimed) {
        return {
          success: false,
          alreadyCheckedIn: true,
          amount: row?.amount != null ? Number(row.amount) : null,
          balance: Number(row?.balance ?? 0),
          message: "今日已签到",
        };
      }

      return {
        success: true,
        alreadyCheckedIn: false,
        amount: Number(row.amount ?? amount),
        balance: Number(row.balance ?? 0),
      };
    },

    async getTransactions(workspaceId, limit = 20) {
      const admin = options.getAdminClient();
      const safeLimit = Math.min(Math.max(limit, 1), 100);

      const { data, error } = await admin
        .from("credit_transactions")
        .select(
          "id, transaction_type, amount, balance_after, job_id, description, created_at",
        )
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(safeLimit);

      if (error) {
        throw new CreditServiceError(
          "credit_query_failed",
          "Failed to query transactions.",
          500,
        );
      }

      return (data ?? []) as CreditTransaction[];
    },

    async getSubscription(workspaceId) {
      const admin = options.getAdminClient();

      const { data, error } = await admin
        .from("subscriptions")
        .select(
          "plan, billing_period, stripe_customer_id, stripe_subscription_id, current_period_start, current_period_end, canceled_at",
        )
        .eq("workspace_id", workspaceId)
        .maybeSingle();

      if (error) {
        throw new CreditServiceError(
          "credit_query_failed",
          "Failed to query subscription.",
          500,
        );
      }

      return {
        plan: (data?.plan as SubscriptionPlan) ?? "free",
        billingPeriod: (data?.billing_period as BillingPeriod) ?? null,
        stripeCustomerId: data?.stripe_customer_id ?? null,
        stripeSubscriptionId: data?.stripe_subscription_id ?? null,
        currentPeriodStart: data?.current_period_start ?? null,
        currentPeriodEnd: data?.current_period_end ?? null,
        canceledAt: data?.canceled_at ?? null,
      };
    },

    async updatePlan(workspaceId, plan) {
      const admin = options.getAdminClient();
      const config = PLAN_CONFIGS[plan];

      // Atomic plan update + credit grant via RPC to avoid read-then-write race condition.
      // The RPC uses FOR UPDATE row locking so concurrent deductions cannot be overwritten.
      // TODO: Remove `as any` after running `supabase gen types` to regenerate database.ts
      const { error } = await (admin.rpc as any)("grant_plan_credits", {
        p_workspace_id: workspaceId,
        p_plan: plan,
        p_credits: config.monthlyCredits,
      });

      if (error) {
        throw new CreditServiceError(
          "credit_plan_update_failed",
          `Failed to update plan: ${error.message}`,
          500,
        );
      }
    },
  };
}

/**
 * Daily check-in resets at midnight China Standard Time (UTC+8), independent
 * of the server's own timezone.
 */
function getCheckInDate(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}
