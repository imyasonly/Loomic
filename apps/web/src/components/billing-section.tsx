"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Crown,
  ExternalLink,
  Gift,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { useCredits } from "@/hooks/use-credits";
import { useSubscription } from "@/hooks/use-subscription";
import { useAuth } from "@/lib/auth-context";
import { redeemPromoCode } from "@/lib/credits-api";
import { BuyCreditsDialog } from "@/components/credits/buy-credits-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function BillingSection() {
  const { session } = useAuth();
  const { refresh: refreshCredits } = useCredits();
  const { subscription, loading, error, cancel } = useSubscription();
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);

  // Promo code redemption state
  const [promoCode, setPromoCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleRedeem = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const token = session?.access_token;
      const trimmed = promoCode.trim();
      if (!token || !trimmed || redeeming) return;
      setRedeeming(true);
      setPromoFeedback(null);
      try {
        const res = await redeemPromoCode(token, trimmed);
        setPromoCode("");
        setPromoFeedback({
          type: "success",
          message: `兑换成功！已到账 +${res.creditsGranted.toLocaleString()} 积分，当前可用余额 ${res.newBalance.toLocaleString()} 积分。`,
        });
        await refreshCredits();
      } catch (err) {
        setPromoFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "兑换失败，请稍后重试。",
        });
      } finally {
        setRedeeming(false);
      }
    },
    [session?.access_token, promoCode, redeeming, refreshCredits],
  );

  const handleCancel = useCallback(async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      await cancel();
      setCancelConfirmOpen(false);
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : "取消订阅失败",
      );
    } finally {
      setCancelling(false);
    }
  }, [cancel]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在加载账单信息...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
        加载订阅信息失败，请稍后重试。
      </div>
    );
  }

  const plan = subscription?.plan ?? "free";
  const isFree = plan === "free";
  const isCancelled = !!subscription?.canceledAt;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold">账单</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          管理你的订阅方案与账单详情。
        </p>
      </div>

      {/* Current plan card */}
      <div className="rounded-lg border p-5">
        <div className="flex items-center gap-2 mb-1">
          <Crown className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">当前方案</span>
        </div>
        <p className="text-2xl font-bold capitalize">{plan}</p>

        {subscription?.billingPeriod && (
          <p className="mt-1 text-sm text-muted-foreground capitalize">
            {subscription.billingPeriod === "yearly" ? "按年计费" : subscription.billingPeriod === "monthly" ? "按月计费" : `${subscription.billingPeriod} 计费`}
          </p>
        )}

        {subscription?.currentPeriodEnd && !isFree && (
          <p className="mt-1 text-sm text-muted-foreground">
            {isCancelled ? "有效期至" : "下次续费日期"}：{" "}
            <span className="font-medium text-foreground">
              {new Date(subscription.currentPeriodEnd).toLocaleDateString(
                "zh-CN",
                { year: "numeric", month: "long", day: "numeric" },
              )}
            </span>
          </p>
        )}

        {isCancelled && (
          <div className="mt-3 flex items-center gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            订阅已取消，当前计费周期结束前仍可正常使用。
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3">
        <Button variant="default" size="lg" onClick={() => setBuyOpen(true)}>
          <CreditCard className="mr-1.5 h-4 w-4" />
          购买积分
        </Button>

        <Link href="/pricing">
          <Button variant="outline" size="lg">
            <Crown className="mr-1.5 h-4 w-4" />
            {isFree ? "积分升级会员" : "更改会员方案"}
          </Button>
        </Link>

        {subscription?.customerPortalUrl && (
          <a
            href={subscription.customerPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline" size="lg">
              <ExternalLink className="mr-1.5 h-4 w-4" />
              管理账单
            </Button>
          </a>
        )}

        {!isFree && !isCancelled && (
          <Button
            variant="destructive"
            size="lg"
            onClick={() => setCancelConfirmOpen(true)}
          >
            取消订阅
          </Button>
        )}
      </div>

      {/* Promo code redemption card */}
      <div id="redeem" className="rounded-lg border p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">兑换积分码</span>
        </div>
        <p className="text-xs text-muted-foreground">
          输入活动或官方发放的兑换码，积分将立即充入当前工作区账户。
        </p>
        <form onSubmit={handleRedeem} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="请输入兑换码（如 RIFF-XXXX）"
            className="font-mono uppercase sm:flex-1"
            disabled={redeeming}
          />
          <Button
            type="submit"
            size="default"
            disabled={redeeming || !promoCode.trim()}
          >
            {redeeming ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                兑换中...
              </>
            ) : (
              "立即兑换"
            )}
          </Button>
        </form>
        {promoFeedback && (
          <p
            className={`text-xs ${
              promoFeedback.type === "success"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-destructive"
            }`}
          >
            {promoFeedback.message}
          </p>
        )}
      </div>

      {/* Buy credits dialog (default Alipay, 16688 optional) */}
      <BuyCreditsDialog open={buyOpen} onClose={() => setBuyOpen(false)} />

      {/* Cancel confirmation dialog */}
      <AnimatePresence>
        {cancelConfirmOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-black/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !cancelling && setCancelConfirmOpen(false)}
            />
            <motion.div
              className="fixed left-1/2 top-1/2 z-50 w-[400px] max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 shadow-lg"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <h3 className="text-lg font-semibold">确认取消订阅？</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                订阅将在当前计费周期结束前继续生效，到期后将自动降级为免费方案。
              </p>

              {cancelError && (
                <p className="mt-3 text-sm text-destructive">
                  {cancelError}
                </p>
              )}

              <div className="mt-5 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setCancelConfirmOpen(false)}
                  disabled={cancelling}
                >
                  保留订阅
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleCancel}
                  disabled={cancelling}
                >
                  {cancelling ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  确认取消
                </Button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
