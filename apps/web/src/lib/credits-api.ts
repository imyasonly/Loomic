// @credits-system — Frontend API client for credit balance, transactions, daily claim, admin ops
import type {
  CreditBalanceResponse,
  CreditTransactionsResponse,
  ClaimDailyResponse,
  SubscriptionPlan,
} from "@loomic/shared";

import { getServerBaseUrl } from "./env";
import { ApiAuthError, ApiApplicationError } from "./server-api";

// ── Helpers ──────────────────────────────────────────────────

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function authJsonHeaders(accessToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    "content-type": "application/json",
  };
}

async function handleErrorResponse(response: Response): Promise<never> {
  if (response.status === 401) {
    throw new ApiAuthError();
  }
  const body = await response.json().catch(() => null);
  const code = body?.error?.code ?? "application_error";
  const message = body?.error?.message ?? "Request failed";
  throw new ApiApplicationError(code, message);
}

// ── Credit APIs ──────────────────────────────────────────────

export async function fetchCredits(
  accessToken: string,
): Promise<CreditBalanceResponse> {
  const response = await fetch(`${getServerBaseUrl()}/api/credits`, {
    headers: authHeaders(accessToken),
  });
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as CreditBalanceResponse;
}

export async function fetchCreditTransactions(
  accessToken: string,
  limit = 20,
): Promise<CreditTransactionsResponse> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/credits/transactions?limit=${limit}`,
    { headers: authHeaders(accessToken) },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as CreditTransactionsResponse;
}

export async function claimDailyCredits(
  accessToken: string,
): Promise<ClaimDailyResponse> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/credits/claim-daily`,
    {
      method: "POST",
      headers: authHeaders(accessToken),
    },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as ClaimDailyResponse;
}

export async function adminSetPlan(
  accessToken: string,
  plan: SubscriptionPlan,
): Promise<CreditBalanceResponse> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/credits/admin/set-plan`,
    {
      method: "POST",
      headers: authJsonHeaders(accessToken),
      body: JSON.stringify({ plan }),
    },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as CreditBalanceResponse;
}

export type RedeemPromoResponse = {
  ok: true;
  creditsGranted: number;
  newBalance: number;
};

const PROMO_ERROR_MAP: Record<string, string> = {
  PROMO_NOT_FOUND: "兑换码不存在，请检查是否输入正确。",
  PROMO_INACTIVE: "该兑换码已停用。",
  PROMO_EXPIRED: "该兑换码已过期。",
  PROMO_EXHAUSTED: "该兑换码已被领完。",
  PROMO_ALREADY_REDEEMED: "你已经使用过该兑换码了。",
};

export const DEFAULT_CREDIT_SHOP_URL = "https://www.16688.com.cn/shop/S222998";

export type PurchaseConfigResponse = {
  shopUrl: string;
  planCreditPrices: Record<string, { monthly: number; yearly: number }>;
};

export async function fetchPurchaseConfig(): Promise<PurchaseConfigResponse> {
  try {
    const response = await fetch(`${getServerBaseUrl()}/api/credits/purchase-config`);
    if (!response.ok) throw new Error("failed");
    return (await response.json()) as PurchaseConfigResponse;
  } catch {
    return {
      shopUrl: DEFAULT_CREDIT_SHOP_URL,
      planCreditPrices: {
        starter: { monthly: 990, yearly: 9900 },
        pro: { monthly: 2990, yearly: 29900 },
        ultra: { monthly: 6990, yearly: 69900 },
        business: { monthly: 19900, yearly: 199000 },
      },
    };
  }
}

export type UpgradePlanWithCreditsResponse = {
  ok: true;
  plan: SubscriptionPlan;
  billingPeriod: "monthly" | "yearly";
  creditsSpent: number;
  newBalance: number;
  currentPeriodEnd: string;
};

export async function upgradePlanWithCredits(
  accessToken: string,
  plan: string,
  billingPeriod: "monthly" | "yearly",
): Promise<UpgradePlanWithCreditsResponse> {
  const response = await fetch(`${getServerBaseUrl()}/api/credits/upgrade-plan`, {
    method: "POST",
    headers: authJsonHeaders(accessToken),
    body: JSON.stringify({ plan, billingPeriod }),
  });
  if (!response.ok) {
    if (response.status === 401) throw new ApiAuthError();
    const body = await response.json().catch(() => null);
    const code = body?.error?.code ?? "upgrade_failed";
    const message = body?.error?.message ?? "开通失败，请稍后重试。";
    throw new ApiApplicationError(code, message);
  }
  return (await response.json()) as UpgradePlanWithCreditsResponse;
}

export async function redeemPromoCode(
  accessToken: string,
  code: string,
): Promise<RedeemPromoResponse> {
  const response = await fetch(`${getServerBaseUrl()}/api/credits/redeem-promo`, {
    method: "POST",
    headers: authJsonHeaders(accessToken),
    body: JSON.stringify({ code: code.trim() }),
  });
  if (!response.ok) {
    if (response.status === 401) throw new ApiAuthError();
    const body = await response.json().catch(() => null);
    const rawMsg = String(body?.error?.message ?? "");
    const mapped =
      Object.entries(PROMO_ERROR_MAP).find(([key]) => rawMsg.includes(key))?.[1] ??
      (rawMsg || "兑换失败，请稍后重试。");
    throw new ApiApplicationError(body?.error?.code ?? "promo_redeem_failed", mapped);
  }
  return (await response.json()) as RedeemPromoResponse;
}
