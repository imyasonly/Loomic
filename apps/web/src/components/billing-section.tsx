"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Crown,
  ExternalLink,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { useSubscription } from "@/hooks/use-subscription";
import { Button } from "@/components/ui/button";

export function BillingSection() {
  const { subscription, loading, error, cancel } = useSubscription();
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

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
        <Link href="/pricing">
          <Button variant="default" size="lg">
            <CreditCard className="mr-1.5 h-4 w-4" />
            {isFree ? "升级方案" : "更改方案"}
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
