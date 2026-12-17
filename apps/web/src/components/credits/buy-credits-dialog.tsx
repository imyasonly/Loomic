// @credits-system — 购买积分弹窗：默认支付宝支付（RSA2 电脑网站支付），可切换 16688 商城购买积分码
"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/lib/auth-context";
import {
  type CreditPackageItem,
  DEFAULT_CREDIT_PACKAGES,
  DEFAULT_CREDIT_SHOP_URL,
  createAlipayOrder,
  fetchPurchaseConfig,
} from "@/lib/credits-api";

type PaymentChannel = "alipay" | "shop16688";

interface BuyCreditsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function BuyCreditsDialog({ open, onClose }: BuyCreditsDialogProps) {
  const { session } = useAuth();

  const [configLoaded, setConfigLoaded] = useState(false);
  const [alipayEnabled, setAlipayEnabled] = useState(false);
  const [shopUrl, setShopUrl] = useState(DEFAULT_CREDIT_SHOP_URL);
  const [packages, setPackages] = useState<CreditPackageItem[]>(
    DEFAULT_CREDIT_PACKAGES,
  );
  const [channel, setChannel] = useState<PaymentChannel>("alipay");
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    DEFAULT_CREDIT_PACKAGES[0]?.id ?? "p10",
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load purchase config each time the dialog opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setConfigLoaded(false);
    setErrorMessage(null);
    setSubmitting(false);

    void fetchPurchaseConfig().then((cfg) => {
      if (cancelled) return;
      setShopUrl(cfg.shopUrl);
      setPackages(cfg.packages);
      setAlipayEnabled(cfg.alipayEnabled);
      setChannel(cfg.alipayEnabled ? "alipay" : "shop16688");
      setSelectedPackageId((prev) =>
        cfg.packages.some((p) => p.id === prev)
          ? prev
          : (cfg.packages[0]?.id ?? prev),
      );
      setConfigLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const selectedPackage =
    packages.find((p) => p.id === selectedPackageId) ?? packages[0] ?? null;

  const handleAlipayPay = useCallback(async () => {
    if (submitting || !selectedPackage) return;
    const token = session?.access_token;
    if (!token) {
      window.location.href = "/login?redirect=/pricing";
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await createAlipayOrder(token, selectedPackage.id);
      // Redirect to Alipay cashier; result comes back to /pay/alipay/return
      window.location.href = res.payUrl;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "创建支付宝订单失败，请稍后重试。",
      );
      setSubmitting(false);
    }
  }, [submitting, selectedPackage, session?.access_token]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[10010] bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!submitting) onClose();
            }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="购买积分"
            className="fixed left-1/2 top-1/2 z-[10011] max-h-[88vh] w-[440px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Heading */}
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                <Zap className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  购买积分
                </h3>
                <p className="text-xs text-muted-foreground">
                  ¥1 = 10 积分 · 支付成功后积分自动到账
                </p>
              </div>
            </div>

            {!configLoaded ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载支付方式...
              </div>
            ) : (
              <div className="space-y-4">
                {/* Channel selector: 默认支付宝，可选 16688 */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (alipayEnabled) {
                        setChannel("alipay");
                        setErrorMessage(null);
                      }
                    }}
                    disabled={!alipayEnabled}
                    className={`relative flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      channel === "alipay" && alipayEnabled
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60"
                    } ${!alipayEnabled ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <CreditCard className="h-4 w-4" />
                      支付宝支付
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {alipayEnabled ? "即时到账 · 默认方式" : "暂未配置"}
                    </span>
                    {channel === "alipay" && alipayEnabled && (
                      <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChannel("shop16688");
                      setErrorMessage(null);
                    }}
                    className={`relative flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      channel === "shop16688"
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Gift className="h-4 w-4" />
                      16688 商城
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      购买积分码后回来兑换
                    </span>
                    {channel === "shop16688" && (
                      <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                </div>

                {/* Alipay packages */}
                {channel === "alipay" && alipayEnabled && (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {packages.map((pkg) => {
                        const active = pkg.id === selectedPackage?.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => setSelectedPackageId(pkg.id)}
                            disabled={submitting}
                            className={`relative rounded-xl border px-2 py-3 text-center transition-colors ${
                              active
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-foreground/30 hover:bg-muted/40"
                            }`}
                          >
                            {pkg.badge && (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium leading-none text-primary-foreground">
                                {pkg.badge}
                              </span>
                            )}
                            <div className="text-lg font-bold tabular-nums text-foreground">
                              {pkg.credits.toLocaleString()}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              积分
                            </div>
                            <div className="mt-1.5 text-xs font-medium text-foreground">
                              ¥{pkg.amountCny}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {errorMessage && (
                      <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        {errorMessage}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleAlipayPay()}
                      disabled={submitting || !selectedPackage}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          正在创建订单...
                        </>
                      ) : (
                        <>
                          <CreditCard className="h-4 w-4" />
                          使用支付宝支付
                          {selectedPackage
                            ? ` ¥${selectedPackage.amountCny}`
                            : ""}
                        </>
                      )}
                    </button>
                    <p className="text-center text-[11px] text-muted-foreground">
                      将跳转至支付宝收银台，支持扫码或登录支付宝付款
                    </p>
                  </>
                )}

                {/* 16688 shop panel */}
                {channel === "shop16688" && (
                  <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      前往 16688 商城选择对应面额购买积分兑换码（1 元 = 10
                      积分），购买后回到本站输入兑换码即可到账。
                    </p>
                    <a
                      href={shopUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onClose}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      <ExternalLink className="h-4 w-4" />
                      前往 16688 商城购买积分码
                    </a>
                    <Link
                      href="/settings?tab=billing#redeem"
                      onClick={onClose}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <Gift className="h-4 w-4" />
                      我已有兑换码，去兑换
                    </Link>
                  </div>
                )}

                {channel === "alipay" && !alipayEnabled && (
                  <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    支付宝支付尚未配置，请先选择 16688 商城购买积分码。
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
