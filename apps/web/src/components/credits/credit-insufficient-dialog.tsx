// @credits-system — Insufficient credits dialog: shown when balance is too low for a generation
"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, CreditCard, Gift, X } from "lucide-react";
import Link from "next/link";

import { BuyCreditsDialog } from "@/components/credits/buy-credits-dialog";

interface CreditInsufficientDialogProps {
  open: boolean;
  onClose: () => void;
  currentBalance: number;
  requiredAmount: number;
  plan: string;
  dailyClaimed: boolean;
  onClaimDaily?: () => Promise<void>;
}

export function CreditInsufficientDialog({
  open,
  onClose,
  currentBalance,
  requiredAmount,
  plan,
  dailyClaimed,
  onClaimDaily,
}: CreditInsufficientDialogProps) {
  const isFree = plan === "free";
  const canClaim = isFree && !dailyClaimed && !!onClaimDaily;
  const [buyOpen, setBuyOpen] = useState(false);

  return (
    <>
    <AnimatePresence>
      {open && (
        <>
          {/* Overlay */}
          <motion.div
            className="fixed inset-0 z-[10000] bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          {/* Dialog */}
          <motion.div
            className="fixed left-1/2 top-1/2 z-[10001] w-[380px] max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Icon */}
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-6 w-6 text-destructive" />
            </div>

            {/* Heading */}
            <h3 className="mb-1 text-lg font-semibold text-foreground">
              积分不足
            </h3>
            <p className="mb-4 text-sm text-muted-foreground/70">
              本次生成需要{" "}
              <span className="font-medium text-foreground">{requiredAmount}</span>{" "}
              积分，当前可用积分仅剩{" "}
              <span className="font-medium text-foreground">
                {currentBalance}
              </span>
              。
            </p>

            {/* Balance comparison */}
            <div className="mb-5 flex items-center justify-between rounded-lg bg-muted px-4 py-3">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">所需</p>
                <p className="text-lg font-semibold tabular-nums text-destructive">
                  {requiredAmount}
                </p>
              </div>
              <div className="text-muted-foreground">/</div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">可用</p>
                <p className="text-lg font-semibold tabular-nums text-foreground">
                  {currentBalance}
                </p>
              </div>
              <div className="text-muted-foreground">=</div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">还差</p>
                <p className="text-lg font-semibold tabular-nums text-muted-foreground">
                  {requiredAmount - currentBalance}
                </p>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col gap-2">
              {canClaim && (
                <button
                  type="button"
                  onClick={async () => {
                    await onClaimDaily();
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-medium text-success-foreground transition-colors hover:bg-success/90"
                >
                  <Gift className="h-4 w-4" />
                  领取每日积分
                </button>
              )}
              <button
                type="button"
                onClick={() => setBuyOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <CreditCard className="h-4 w-4" />
                购买积分
              </button>
              <Link
                href="/settings?tab=billing#redeem"
                onClick={onClose}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Gift className="h-4 w-4" />
                已有兑换码？去兑换
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-lg px-4 py-2 text-sm text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
              >
                取消
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
    <BuyCreditsDialog open={buyOpen} onClose={() => setBuyOpen(false)} />
    </>
  );
}
