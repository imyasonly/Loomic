import crypto from "node:crypto";
import { describe, expect, it } from "vitest";

import type { AdminSupabaseClient } from "../../supabase/admin.js";
import { createAlipayService } from "./alipay-service.js";

function makeKeys() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const privatePem = privateKey.export({
    type: "pkcs8",
    format: "pem",
  }) as string;
  const publicPem = publicKey.export({ type: "spki", format: "pem" }) as string;
  return { privatePem, publicPem };
}

const { privatePem, publicPem } = makeKeys();

function createMockAdminClient(
  captured: Array<{ table: string; row: Record<string, unknown> }>,
): AdminSupabaseClient {
  const admin = {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        maybeSingle() {
          return Promise.resolve({ data: null, error: null });
        },
        insert(row: Record<string, unknown>) {
          captured.push({ table, row });
          return Promise.resolve({ error: null });
        },
      };
    },
  };
  return admin as unknown as AdminSupabaseClient;
}

function makeService(overrides: { alipayWapEnabled?: string } = {}) {
  const captured: Array<{ table: string; row: Record<string, unknown> }> = [];
  const service = createAlipayService({
    env: {
      webOrigin: "https://studio.riffwave.top",
      alipayAppId: "2021007135625137",
      alipayPrivateKey: privatePem,
      alipayPublicKey: publicPem,
      ...overrides,
    },
    getAdminClient: () => createMockAdminClient(captured),
  });
  return { service, captured };
}

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

describe("alipay-service createOrder scene selection", () => {
  it("uses 手机网站支付 (wap.pay / QUICK_WAP_WAY) for mobile User-Agent", async () => {
    const { service, captured } = makeService();
    const result = await service.createOrder({
      workspaceId: "ws-1",
      userId: "user-1",
      packageId: "p10",
      userAgent: IPHONE_UA,
    });
    expect(result.scene).toBe("wap");
    const q = new URL(result.payUrl).searchParams;
    expect(q.get("method")).toBe("alipay.trade.wap.pay");
    const biz = JSON.parse(q.get("biz_content") ?? "{}") as Record<
      string,
      unknown
    >;
    expect(biz.product_code).toBe("QUICK_WAP_WAY");
    expect(biz.quit_url).toBe("https://studio.riffwave.top/pricing");
    expect(captured[0]).toMatchObject({
      table: "alipay_orders",
      row: { status: "pending", credits: 100, package_id: "p10" },
    });
  });

  it("uses 电脑网站支付 (page.pay / FAST_INSTANT_TRADE_PAY) for desktop User-Agent", async () => {
    const { service } = makeService();
    const result = await service.createOrder({
      workspaceId: "ws-1",
      userId: "user-1",
      packageId: "p10",
      userAgent: DESKTOP_UA,
    });
    expect(result.scene).toBe("page");
    const q = new URL(result.payUrl).searchParams;
    expect(q.get("method")).toBe("alipay.trade.page.pay");
    const biz = JSON.parse(q.get("biz_content") ?? "{}") as Record<
      string,
      unknown
    >;
    expect(biz.product_code).toBe("FAST_INSTANT_TRADE_PAY");
    expect(biz.quit_url).toBeUndefined();
  });

  it("falls back to page.pay for mobile UA when ALIPAY_WAP_ENABLED=false", async () => {
    const { service } = makeService({ alipayWapEnabled: "false" });
    const result = await service.createOrder({
      workspaceId: "ws-1",
      userId: "user-1",
      packageId: "p10",
      userAgent: IPHONE_UA,
    });
    expect(result.scene).toBe("page");
    expect(new URL(result.payUrl).searchParams.get("method")).toBe(
      "alipay.trade.page.pay",
    );
  });
});
