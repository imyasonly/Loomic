// @credits-system — Alipay credit purchase lifecycle: create order, verify notify, idempotent settle
import { randomBytes, randomUUID } from "node:crypto";

import type { ServerEnv } from "../../config/env.js";
import type { AdminSupabaseClient } from "../../supabase/admin.js";
import {
  type AlipayConfig,
  type AlipayPayScene,
  buildAlipayCashierUrl,
  isMobileUserAgent,
  resolveAlipayConfig,
  verifyAlipaySign,
} from "./alipay-client.js";
import { type CreditPackage, loadCreditPackages } from "./credit-packages.js";

export class AlipayServiceError extends Error {
  readonly statusCode: number;
  readonly code:
    | "alipay_not_configured"
    | "invalid_package"
    | "invalid_alipay_signature"
    | "invalid_alipay_request"
    | "order_not_found"
    | "amount_mismatch"
    | "order_create_failed"
    | "order_query_failed"
    | "settle_failed";

  constructor(
    code: AlipayServiceError["code"],
    message: string,
    statusCode: number,
  ) {
    super(message);
    this.name = "AlipayServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type AlipayOrderStatus = "pending" | "paid" | "closed" | "failed";

export type AlipayOrderView = {
  outTradeNo: string;
  status: AlipayOrderStatus;
  packageId: string | null;
  credits: number;
  amountCny: number;
  tradeNo: string | null;
  paidAt: string | null;
  createdAt: string | null;
};

export type CreateAlipayOrderResult = {
  outTradeNo: string;
  payUrl: string;
  packageId: string;
  credits: number;
  amountCny: number;
  subject: string;
  /** Which Alipay product the cashier URL targets: page (PC) or wap (H5) */
  scene: AlipayPayScene;
};

export type AlipayService = {
  readonly isConfigured: boolean;
  createOrder(input: {
    workspaceId: string;
    userId: string;
    packageId: string;
    /** Browser User-Agent, used to pick wap.pay for mobile browsers */
    userAgent?: string | null;
  }): Promise<CreateAlipayOrderResult>;
  /** Verify and process an async notify (form params). Returns true when acked with `success`. */
  handleNotify(params: Record<string, string>): Promise<boolean>;
  /** Verify the browser sync-return params and settle if paid (idempotent). */
  confirmReturn(input: {
    workspaceId: string;
    params: Record<string, string>;
  }): Promise<{
    status: "paid" | "pending";
    creditsGranted: number;
    newBalance: number;
  }>;
  getOrder(input: {
    workspaceId: string;
    outTradeNo: string;
  }): Promise<AlipayOrderView>;
};

type EnvSlice = Pick<
  ServerEnv,
  | "webOrigin"
  | "alipayAppId"
  | "alipayPrivateKey"
  | "alipayPublicKey"
  | "alipayGatewayUrl"
  | "alipayNotifyUrl"
  | "alipayReturnUrl"
  | "alipaySellerId"
  | "alipayWapEnabled"
>;

const SUCCESS_TRADE_STATUSES = new Set(["TRADE_SUCCESS", "TRADE_FINISHED"]);

function generateOutTradeNo(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = randomBytes(5).toString("hex").toUpperCase();
  return `RW${ts}${rand}`;
}

function parseAmount(value: unknown): number | null {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function mapSettleError(error: {
  message?: string;
  code?: string;
}): AlipayServiceError {
  const msg = error.message ?? "Failed to settle Alipay order";
  if (msg.includes("ORDER_NOT_FOUND")) {
    return new AlipayServiceError("order_not_found", "支付宝订单不存在。", 404);
  }
  if (msg.includes("AMOUNT_MISMATCH")) {
    return new AlipayServiceError(
      "amount_mismatch",
      "支付金额与订单金额不一致。",
      400,
    );
  }
  return new AlipayServiceError("settle_failed", `积分入账失败：${msg}`, 500);
}

export function createAlipayService(options: {
  env: EnvSlice;
  getAdminClient: () => AdminSupabaseClient;
}): AlipayService {
  const { getAdminClient } = options;
  const config: AlipayConfig | null = resolveAlipayConfig(options.env);

  function requireConfig(): AlipayConfig {
    if (!config) {
      throw new AlipayServiceError(
        "alipay_not_configured",
        "支付宝支付尚未配置，请先配置 ALIPAY_APP_ID / ALIPAY_PRIVATE_KEY / ALIPAY_PUBLIC_KEY。",
        503,
      );
    }
    return config;
  }

  async function settleOrder(input: {
    outTradeNo: string;
    tradeNo?: string | null;
    buyerId?: string | null;
    amount: unknown;
    rawNotify: Record<string, string>;
    workspaceId?: string;
  }): Promise<{
    alreadyPaid: boolean;
    creditsGranted: number;
    newBalance: number;
  }> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = getAdminClient() as any;
    const { data, error } = await db.rpc("settle_alipay_order", {
      p_out_trade_no: input.outTradeNo,
      p_trade_no: input.tradeNo ?? null,
      p_buyer_id: input.buyerId ?? null,
      p_amount: input.amount,
      p_raw_notify: JSON.stringify(input.rawNotify ?? {}),
      p_workspace_id: input.workspaceId ?? null,
    });
    if (error) {
      throw mapSettleError(error);
    }
    const row = Array.isArray(data) ? data[0] : data;
    return {
      alreadyPaid:
        Boolean(Number(row?.already_paid ?? 0)) || row?.already_paid === true,
      creditsGranted: Number(row?.credits_granted ?? 0),
      newBalance: Number(row?.new_balance ?? 0),
    };
  }

  return {
    isConfigured: Boolean(config),

    async createOrder({ workspaceId, userId, packageId, userAgent }) {
      const cfg = requireConfig();
      // Mobile H5 browsers (portrait / touch) go through 手机网站支付; PC uses 电脑网站支付.
      const scene: AlipayPayScene =
        cfg.wapEnabled && isMobileUserAgent(userAgent) ? "wap" : "page";
      const packages: CreditPackage[] =
        await loadCreditPackages(getAdminClient);
      const pkg = packages.find((item) => item.id === packageId);
      if (!pkg) {
        throw new AlipayServiceError(
          "invalid_package",
          "请选择有效的积分充值套餐。",
          400,
        );
      }

      const outTradeNo = generateOutTradeNo();
      const amountText = pkg.amountCny.toFixed(2);
      const subject = `即浪工坊积分充值 ${pkg.credits.toLocaleString()} 积分`;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = getAdminClient() as any;
      const { error: insertError } = await db.from("alipay_orders").insert({
        id: randomUUID(),
        out_trade_no: outTradeNo,
        workspace_id: workspaceId,
        user_id: userId,
        package_id: pkg.id,
        subject,
        credits: pkg.credits,
        amount_cny: amountText,
        status: "pending",
      });
      if (insertError) {
        throw new AlipayServiceError(
          "order_create_failed",
          `创建支付订单失败：${insertError.message}`,
          500,
        );
      }

      let payUrl: string;
      try {
        payUrl = buildAlipayCashierUrl(cfg, {
          outTradeNo,
          totalAmount: amountText,
          subject,
          body: `积分充值 ${pkg.credits} 积分`,
          timeoutExpress: "30m",
          scene,
          quitUrl: `${options.env.webOrigin.replace(/\/+$/, "")}/pricing`,
        });
      } catch (error) {
        throw new AlipayServiceError(
          "order_create_failed",
          `生成支付宝收银台链接失败：${
            error instanceof Error ? error.message : "unknown error"
          }`,
          500,
        );
      }

      return {
        outTradeNo,
        payUrl,
        packageId: pkg.id,
        credits: pkg.credits,
        amountCny: pkg.amountCny,
        subject,
        scene,
      };
    },

    async handleNotify(params) {
      if (!config) return false;
      if (!verifyAlipaySign(params, config.alipayPublicKey)) {
        console.warn("[Alipay] Notify signature verification failed");
        return false;
      }
      if (params.app_id !== config.appId) {
        console.warn("[Alipay] Notify app_id mismatch");
        return false;
      }
      if (config.sellerId && params.seller_id !== config.sellerId) {
        console.warn("[Alipay] Notify seller_id mismatch");
        return false;
      }

      const tradeStatus = params.trade_status ?? "";
      if (!SUCCESS_TRADE_STATUSES.has(tradeStatus)) {
        // Non-success statuses (WAIT_BUYER_PAY / TRADE_CLOSED) are acknowledged without granting credits.
        return true;
      }

      const outTradeNo = params.out_trade_no?.trim();
      if (!outTradeNo) {
        return false;
      }

      await settleOrder({
        outTradeNo,
        tradeNo: params.trade_no ?? null,
        buyerId: params.buyer_id ?? null,
        amount: params.total_amount,
        rawNotify: params,
      });
      return true;
    },

    async confirmReturn({ workspaceId, params }) {
      const cfg = requireConfig();
      if (!verifyAlipaySign(params, cfg.alipayPublicKey)) {
        throw new AlipayServiceError(
          "invalid_alipay_signature",
          "支付宝回跳参数签名校验失败。",
          400,
        );
      }
      if (params.app_id && params.app_id !== cfg.appId) {
        throw new AlipayServiceError(
          "invalid_alipay_request",
          "支付宝应用 ID 不匹配。",
          400,
        );
      }
      if (
        cfg.sellerId &&
        params.seller_id &&
        params.seller_id !== cfg.sellerId
      ) {
        throw new AlipayServiceError(
          "invalid_alipay_request",
          "支付宝收款方不匹配。",
          400,
        );
      }

      const outTradeNo = params.out_trade_no?.trim();
      if (!outTradeNo) {
        throw new AlipayServiceError(
          "invalid_alipay_request",
          "缺少订单号。",
          400,
        );
      }
      if (
        params.trade_status &&
        !SUCCESS_TRADE_STATUSES.has(params.trade_status)
      ) {
        return { status: "pending", creditsGranted: 0, newBalance: 0 };
      }
      if (!params.trade_no) {
        // Without a trade_no we cannot prove payment from the return params alone.
        return { status: "pending", creditsGranted: 0, newBalance: 0 };
      }

      const settled = await settleOrder({
        workspaceId,
        outTradeNo,
        tradeNo: params.trade_no,
        buyerId: params.buyer_id ?? null,
        amount: params.total_amount,
        rawNotify: params,
      });
      return {
        status: "paid",
        creditsGranted: settled.creditsGranted,
        newBalance: settled.newBalance,
      };
    },

    async getOrder({ workspaceId, outTradeNo }) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = getAdminClient() as any;
      const { data, error } = await db
        .from("alipay_orders")
        .select(
          "out_trade_no, status, package_id, credits, amount_cny, trade_no, paid_at, created_at",
        )
        .eq("workspace_id", workspaceId)
        .eq("out_trade_no", outTradeNo)
        .maybeSingle();
      if (error) {
        throw new AlipayServiceError(
          "order_query_failed",
          `查询支付订单失败：${error.message}`,
          500,
        );
      }
      if (!data) {
        throw new AlipayServiceError(
          "order_not_found",
          "支付订单不存在。",
          404,
        );
      }
      const statusRaw = String(data.status ?? "pending");
      const status: AlipayOrderStatus =
        statusRaw === "paid" || statusRaw === "closed" || statusRaw === "failed"
          ? statusRaw
          : "pending";
      return {
        outTradeNo: String(data.out_trade_no),
        status,
        packageId: data.package_id ? String(data.package_id) : null,
        credits: Number(data.credits ?? 0),
        amountCny: parseAmount(data.amount_cny) ?? 0,
        tradeNo: data.trade_no ? String(data.trade_no) : null,
        paidAt: data.paid_at ? String(data.paid_at) : null,
        createdAt: data.created_at ? String(data.created_at) : null,
      };
    },
  };
}
