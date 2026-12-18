// @credits-system — Sidebar credit balance widget with popover and animated counter
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Sparkles, ChevronRight, Zap, Gift, CreditCard } from "lucide-react";
import Link from "next/link";
import { useCredits } from "@/hooks/use-credits";
import { BuyCreditsDialog } from "@/components/credits/buy-credits-dialog";

// ── Animated number display ──────────────────────────────────

function AnimatedBalance({ value }: { value: number }) {
  const [displayed, setDisplayed] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (prev === value) return;

    const diff = value - prev;
    const steps = Math.min(Math.abs(diff), 20);
    const stepTime = Math.max(30, 400 / steps);
    let step = 0;

    const timer = setInterval(() => {
      step++;
      const progress = step / steps;
      // Ease-out curve
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(prev + diff * eased));
      if (step >= steps) {
        clearInterval(timer);
        setDisplayed(value);
      }
    }, stepTime);

    return () => clearInterval(timer);
  }, [value]);

  return <span>{displayed.toLocaleString()}</span>;
}

// ── Plan badge color map ─────────────────────────────────────

const PLAN_COLORS: Record<string, string> = {
  free: "bg-muted text-muted-foreground",
  starter: "bg-muted text-muted-foreground",
  pro: "bg-primary/15 text-foreground",
  ultra: "bg-primary/20 text-primary-foreground",
  business: "bg-primary/20 text-primary-foreground",
};

// ── Main component ───────────────────────────────────────────

export function CreditBalance() {
  const { balance, plan, dailyCheckIn, loading, checkIn } = useCredits();

  const [open, setOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInNotice, setCheckInNotice] = useState<{
    type: "success" | "error" | "upgrade";
    message: string;
  } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        btnRef.current &&
        !btnRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open]);

  // Position popover to the right of the sidebar button
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    setPopoverStyle({
      position: "fixed",
      bottom: window.innerHeight - rect.bottom - 4,
      left: rect.right + 12,
      zIndex: 9999,
    });
  }, [open]);

  const handleCheckIn = async () => {
    if (checkingIn) return;
    setCheckingIn(true);
    setCheckInNotice(null);
    const result = await checkIn();
    setCheckingIn(false);
    if (!result) {
      setCheckInNotice({ type: "error", message: "签到失败，请稍后重试" });
      return;
    }
    if (result.requiresUpgrade) {
      setCheckInNotice({
        type: "upgrade",
        message:
          result.message ?? "每日签到为 Starter 及以上会员专属权益，升级后即可参与。",
      });
      return;
    }
    if (result.success && result.amount != null) {
      setCheckInNotice({
        type: "success",
        message: `签到成功，获得 +${result.amount} 积分`,
      });
    } else {
      setCheckInNotice({ type: "error", message: result.message ?? "今日已签到" });
    }
  };

  if (loading) {
    return (
      <div className="flex h-9 w-9 items-center justify-center">
        <div className="h-4 w-4 animate-pulse rounded-full bg-primary" />
      </div>
    );
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          setCheckInNotice(null);
          setOpen((v) => !v);
        }}
        title={`${balance} 积分`}
        className="relative flex h-9 w-9 flex-col items-center justify-center gap-0.5 rounded-full transition-colors hover:bg-muted"
      >
        <Sparkles className="h-4 w-4 text-muted-foreground" />
        <span className="text-[9px] font-medium leading-none text-muted-foreground tabular-nums">
          {balance > 9999 ? `${Math.floor(balance / 1000)}k` : balance}
        </span>
      </button>

      {/* Popover */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            <div ref={popoverRef} style={popoverStyle}>
              <motion.div
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                className="w-64 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl"
              >
              {/* Balance section */}
              <div className="mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-muted-foreground" />
                  <span className="text-2xl font-semibold tabular-nums text-foreground">
                    <AnimatedBalance value={balance} />
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  可用积分
                </p>
              </div>

              {/* Plan badge */}
              <div className="mb-3 flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${PLAN_COLORS[plan] ?? PLAN_COLORS.free}`}
                >
                  {plan}
                </span>
              </div>

              {/* Divider */}
              <div className="mb-3 h-px bg-border" />

              {/* Daily check-in */}
              <div className="mb-2">
                {plan !== "free" && dailyCheckIn.claimed ? (
                  <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      今日已签到
                      {dailyCheckIn.amount != null
                        ? `，获得 ${dailyCheckIn.amount} 积分`
                        : ""}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    disabled={checkingIn}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Gift className="h-4 w-4" />
                    {checkingIn ? "签到中..." : "每日签到"}
                  </button>
                )}
                <p className="mt-1 text-center text-[10px] text-muted-foreground">
                  每日签到随机获得 1–10 积分
                </p>
                {checkInNotice && (
                  <div
                    className={`mt-1 flex items-center justify-center gap-1 text-center text-[11px] ${
                      checkInNotice.type === "success"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : checkInNotice.type === "upgrade"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-destructive"
                    }`}
                  >
                    <span>{checkInNotice.message}</span>
                    {checkInNotice.type === "upgrade" && (
                      <Link
                        href="/pricing"
                        onClick={() => setOpen(false)}
                        className="shrink-0 font-semibold underline underline-offset-2"
                      >
                        去升级
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* Buy credits: 默认支付宝支付，可切换 16688 */}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setBuyOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted"
              >
                <span className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-muted-foreground" />
                  购买积分
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>

              {/* Redeem promo code link */}
              <Link
                href="/settings?tab=billing#redeem"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted"
              >
                <span className="flex items-center gap-2">
                  <Gift className="h-4 w-4 text-muted-foreground" />
                  兑换积分码
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              {/* Upgrade link */}
              {plan !== "business" && (
                <Link
                  href="/pricing"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-muted-foreground" />
                    升级方案
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              )}
              </motion.div>
            </div>
          </AnimatePresence>,
          document.body,
        )}

      <BuyCreditsDialog open={buyOpen} onClose={() => setBuyOpen(false)} />
    </>
  );
}
