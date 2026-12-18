// @credits-system — Frontend API client for credit balance, transactions, daily check-in, admin ops
import type {
  CreditBalanceResponse,
  CreditTransactionsResponse,
  DailyCheckInResponse,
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

export async function checkInDailyCredits(
  accessToken: string,
): Promise<DailyCheckInResponse> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/credits/daily-check-in`,
    {
      method: "POST",
      headers: authHeaders(accessToken),
    },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as DailyCheckInResponse;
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

export type CreditPackageItem = {
  id: string;
  amountCny: number;
  credits: number;
  badge?: string | null;
};

export const DEFAULT_CREDIT_PACKAGES: CreditPackageItem[] = [
  { id: "p10", amountCny: 10, credits: 100 },
  { id: "p30", amountCny: 30, credits: 300 },
  { id: "p50", amountCny: 50, credits: 500, badge: "热门" },
  { id: "p100", amountCny: 100, credits: 1000, badge: "超值" },
  { id: "p200", amountCny: 200, credits: 2000 },
  { id: "p500", amountCny: 500, credits: 5000 },
];

export type PurchaseConfigResponse = {
  shopUrl: string;
  planCreditPrices: Record<string, { monthly: number; yearly: number }>;
  packages: CreditPackageItem[];
  alipayEnabled: boolean;
  defaultChannel: "alipay" | "shop16688";
};

export async function fetchPurchaseConfig(): Promise<PurchaseConfigResponse> {
  try {
    const response = await fetch(`${getServerBaseUrl()}/api/credits/purchase-config`);
    if (!response.ok) throw new Error("failed");
    const data = (await response.json()) as Partial<PurchaseConfigResponse>;
    return {
      shopUrl: data.shopUrl || DEFAULT_CREDIT_SHOP_URL,
      planCreditPrices: data.planCreditPrices ?? {
        starter: { monthly: 99, yearly: 990 },
        pro: { monthly: 299, yearly: 2990 },
        ultra: { monthly: 699, yearly: 6990 },
        business: { monthly: 1990, yearly: 19900 },
      },
      packages:
        Array.isArray(data.packages) && data.packages.length > 0
          ? data.packages
          : DEFAULT_CREDIT_PACKAGES,
      alipayEnabled: Boolean(data.alipayEnabled),
      defaultChannel:
        data.defaultChannel === "alipay" || data.defaultChannel === "shop16688"
          ? data.defaultChannel
          : data.alipayEnabled
            ? "alipay"
            : "shop16688",
    };
  } catch {
    return {
      shopUrl: DEFAULT_CREDIT_SHOP_URL,
      planCreditPrices: {
        starter: { monthly: 99, yearly: 990 },
        pro: { monthly: 299, yearly: 2990 },
        ultra: { monthly: 699, yearly: 6990 },
        business: { monthly: 1990, yearly: 19900 },
      },
      packages: DEFAULT_CREDIT_PACKAGES,
      alipayEnabled: false,
      defaultChannel: "shop16688",
    };
  }
}

// ── Alipay 积分充值 APIs ────────────────────────────────────

export type CreateAlipayOrderResponse = {
  outTradeNo: string;
  payUrl: string;
  packageId: string;
  credits: number;
  amountCny: number;
  subject: string;
};

export async function createAlipayOrder(
  accessToken: string,
  packageId: string,
): Promise<CreateAlipayOrderResponse> {
  const response = await fetch(`${getServerBaseUrl()}/api/payments/alipay/orders`, {
    method: "POST",
    headers: authJsonHeaders(accessToken),
    body: JSON.stringify({ packageId }),
  });
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as CreateAlipayOrderResponse;
}

export type AlipayOrderView = {
  outTradeNo: string;
  status: "pending" | "paid" | "closed" | "failed";
  packageId: string | null;
  credits: number;
  amountCny: number;
  tradeNo: string | null;
  paidAt: string | null;
  createdAt: string | null;
};

export async function fetchAlipayOrder(
  accessToken: string,
  outTradeNo: string,
): Promise<AlipayOrderView> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/payments/alipay/orders/${encodeURIComponent(outTradeNo)}`,
    { headers: authHeaders(accessToken) },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as AlipayOrderView;
}

export type ConfirmAlipayReturnResponse = {
  status: "paid" | "pending";
  creditsGranted: number;
  newBalance: number;
};

export async function confirmAlipayReturn(
  accessToken: string,
  params: Record<string, string>,
): Promise<ConfirmAlipayReturnResponse> {
  const response = await fetch(
    `${getServerBaseUrl()}/api/payments/alipay/sync-return`,
    {
      method: "POST",
      headers: authJsonHeaders(accessToken),
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) return handleErrorResponse(response);
  return (await response.json()) as ConfirmAlipayReturnResponse;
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
