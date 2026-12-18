"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, ExternalLink, Gift, Settings, Sparkles } from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import {
  DEFAULT_CREDIT_SHOP_URL,
  fetchPurchaseConfig,
  upgradePlanWithCredits,
} from "@/lib/credits-api";
import { BuyCreditsDialog } from "@/components/credits/buy-credits-dialog";
import { useCredits } from "@/hooks/use-credits";
import { useSubscription } from "@/hooks/use-subscription";

import type { BillingPeriod } from "./components/pricing-data";
import { PricingNav } from "./components/pricing-nav";
import { PricingHero } from "./components/pricing-hero";
import { PricingToggle } from "./components/pricing-toggle";
import { PricingCards } from "./components/pricing-cards";
import { PricingComparison } from "./components/pricing-comparison";
import { PricingFAQ } from "./components/pricing-faq";
import { PricingCTA } from "./components/pricing-cta";

export default function PricingPage() {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("monthly");
  const [shopUrl, setShopUrl] = useState(DEFAULT_CREDIT_SHOP_URL);
  const [buyOpen, setBuyOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
    isInsufficient?: boolean;
  } | null>(null);

  const { session } = useAuth();
  const { balance, refresh: refreshCredits } = useCredits();
  const { subscription, refresh: refreshSubscription } = useSubscription();

  useEffect(() => {
    void fetchPurchaseConfig().then((cfg) => {
      if (cfg.shopUrl) setShopUrl(cfg.shopUrl);
    });
  }, []);

  const handleCheckout = useCallback(
    async (plan: string, period: BillingPeriod) => {
      const token = session?.access_token;
      if (!token) {
        window.location.href = "/login?redirect=/pricing";
        return;
      }

      setFeedback(null);
      try {
        const res = await upgradePlanWithCredits(token, plan, period);
        setFeedback({
          type: "success",
          message: `开通成功！已消耗 ${res.creditsSpent.toLocaleString()} 积分升级为 ${res.plan.toUpperCase()} 会员，当前剩余 ${res.newBalance.toLocaleString()} 积分。`,
        });
        await Promise.all([refreshCredits(), refreshSubscription()]);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "开通失败，请稍后重试。",
          isInsufficient: code === "insufficient_credits",
        });
      }
    },
    [session?.access_token, refreshCredits, refreshSubscription],
  );

  const hasActiveSubscription =
    subscription?.plan && subscription.plan !== "free";

  return (
    <div className="min-h-screen bg-background">
      <PricingNav />

      <main>
        <PricingHero />

        {/* Credit balance & 16688 shop bar */}
        <div className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
          {session?.access_token && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Sparkles className="h-4 w-4 text-amber-500" />
              当前余额：
              <span className="font-semibold tabular-nums text-foreground">
                {balance.toLocaleString()} 积分
              </span>
            </span>
          )}
          {hasActiveSubscription && (
            <span className="text-muted-foreground">
              当前方案：{" "}
              <span className="font-medium capitalize text-foreground">
                {subscription.plan}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setBuyOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <CreditCard className="h-3.5 w-3.5" />
            购买积分
          </button>
          <a
            href={shopUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            16688 商城
          </a>
          <Link
            href="/settings?tab=billing#redeem"
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Gift className="h-3.5 w-3.5" />
            兑换积分码
          </Link>
          {hasActiveSubscription && (
            <Link
              href="/settings?tab=billing"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Settings className="h-3.5 w-3.5" />
              管理
            </Link>
          )}
        </div>

        {/* Upgrade feedback */}
        {feedback && (
          <div
            className={`mx-auto mb-6 max-w-2xl rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            <p>{feedback.message}</p>
            {feedback.isInsufficient && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBuyOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  购买积分（支付宝）
                </button>
                <a
                  href={shopUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  去 16688 购买积分兑换码
                </a>
                <Link
                  href="/settings?tab=billing#redeem"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <Gift className="h-3.5 w-3.5" />
                  我有兑换码，立即兑换
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Billing toggle + cards */}
        <section className="px-6">
          <div className="mb-10 flex flex-col items-center gap-2">
            <PricingToggle value={billingPeriod} onChange={setBillingPeriod} />
            <p className="text-center text-xs text-muted-foreground">
              会员开通仅解锁对应等级的模型与功能权限，不赠送积分；Starter 及以上会员每日签到可随机获得 1–10 积分，积分按实际生成消耗扣减。
            </p>
          </div>
          <PricingCards
            billingPeriod={billingPeriod}
            currentPlan={subscription?.plan ?? null}
            onCheckout={handleCheckout}
          />
        </section>

        {/* Feature comparison */}
        <div id="features">
          <PricingComparison />
        </div>

        <PricingFAQ />
        <PricingCTA />
      </main>

      <BuyCreditsDialog open={buyOpen} onClose={() => setBuyOpen(false)} />
    </div>
  );
}
