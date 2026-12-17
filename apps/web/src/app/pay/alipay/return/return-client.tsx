// @credits-system — 支付宝支付同步回跳结果页：验签确认 + 轮询订单状态直至到账
"use client";

import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/lib/auth-context";
import {
  confirmAlipayReturn,
  fetchAlipayOrder,
  fetchCredits,
} from "@/lib/credits-api";

type Phase =
  | "confirming"
  | "success"
  | "pending"
  | "error"
  | "unauthenticated"
  | "missing";

export function AlipayReturnClient() {
  const { session, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const outTradeNo = searchParams.get("out_trade_no") ?? "";

  const [phase, setPhase] = useState<Phase>("confirming");
  const [credits, setCredits] = useState(0);
  const [newBalance, setNewBalance] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    const token = session?.access_token;
    if (!token) {
      setPhase("unauthenticated");
      return;
    }
    if (!outTradeNo) {
      setPhase("missing");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const params: Record<string, string> = {};
    new URLSearchParams(searchKey).forEach((value, key) => {
      params[key] = value;
    });

    const refreshBalance = async () => {
      try {
        const res = await fetchCredits(token);
        if (!cancelled) setNewBalance(res.balance);
      } catch {
        // Non-critical — balance is also shown on the billing page
      }
    };

    const run = async () => {
      setPhase("confirming");
      setMessage(null);

      // 1. Verify Alipay-signed return params and settle immediately (idempotent)
      let settled = false;
      try {
        const res = await confirmAlipayReturn(token, params);
        if (cancelled) return;
        if (res.status === "paid") {
          setCredits(res.creditsGranted);
          setNewBalance(res.newBalance);
          setPhase("success");
          settled = true;
        }
      } catch {
        // Fall back to polling the order status (async notify may arrive shortly)
      }
      if (cancelled || settled) return;

      // 2. Poll order status; async notify could land any moment
      let attempts = 0;
      const poll = async () => {
        try {
          const order = await fetchAlipayOrder(token, outTradeNo);
          if (cancelled) return;
          if (order.status === "paid") {
            setCredits(order.credits);
            setPhase("success");
            void refreshBalance();
            return;
          }
          if (order.status === "closed" || order.status === "failed") {
            setMessage("订单已关闭或支付失败，请重新发起支付。");
            setPhase("error");
            return;
          }
        } catch {
          // Ignore transient polling errors
        }
        attempts += 1;
        if (attempts >= 20) {
          setPhase("pending");
          return;
        }
        timer = setTimeout(() => {
          if (!cancelled) void poll();
        }, 1500);
      };
      await poll();
    };

    void run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [authLoading, session?.access_token, outTradeNo, searchKey]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
        {phase === "confirming" && (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              正在确认支付结果
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              请勿关闭页面，确认到账后会自动刷新积分余额...
            </p>
          </>
        )}

        {phase === "success" && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              支付成功，积分已到账
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              本次充值{" "}
              <span className="font-semibold text-foreground">
                +{credits.toLocaleString()}
              </span>{" "}
              积分
              {newBalance !== null && (
                <>
                  ，当前可用余额{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {newBalance.toLocaleString()}
                  </span>{" "}
                  积分
                </>
              )}
              。
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Link
                href="/home"
                className="flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                返回工作台
              </Link>
              <Link
                href="/settings?tab=billing"
                className="flex w-full items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                查看账单明细
              </Link>
            </div>
          </>
        )}

        {phase === "pending" && (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              支付结果确认中
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              如已完成付款，积分会在稍后自动到账，无需重复支付。可稍后在账单页刷新查看余额。
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <RefreshCw className="h-4 w-4" />
                刷新查看结果
              </button>
              <Link
                href="/settings?tab=billing"
                className="flex w-full items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                返回账单页
              </Link>
            </div>
          </>
        )}

        {phase === "error" && (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              支付未完成
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {message ?? "支付失败，请稍后重试。"}
            </p>
            <Link
              href="/pricing"
              className="mt-6 flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              重新购买
            </Link>
          </>
        )}

        {phase === "unauthenticated" && (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              请先登录
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              登录后即可查看本次支付宝充值的到账结果。
            </p>
            <Link
              href="/login"
              className="mt-6 flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              前往登录
            </Link>
          </>
        )}

        {phase === "missing" && (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-4 text-lg font-semibold text-foreground">
              缺少订单信息
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              未找到支付宝回跳的订单号，请前往账单页查看积分是否已到账。
            </p>
            <Link
              href="/settings?tab=billing"
              className="mt-6 flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              前往账单页
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
