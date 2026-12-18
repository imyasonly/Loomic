// @credits-system — React hook for credit balance, daily check-in, and auto-refresh on focus
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CreditBalanceResponse,
  DailyCheckInResponse,
} from "@loomic/shared";
import { useAuth } from "@/lib/auth-context";
import { checkInDailyCredits, fetchCredits } from "@/lib/credits-api";

interface UseCreditsReturn {
  balance: number;
  plan: string;
  limits: CreditBalanceResponse["limits"] | null;
  dailyCheckIn: { claimed: boolean; amount: number | null };
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  checkIn: () => Promise<DailyCheckInResponse | null>;
}

export function useCredits(): UseCreditsReturn {
  const { session } = useAuth();
  const accessTokenRef = useRef(session?.access_token);
  accessTokenRef.current = session?.access_token;

  const [data, setData] = useState<CreditBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const token = accessTokenRef.current;
    if (!token) return;
    try {
      const result = await fetchCredits(token);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch credits");
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch on mount
  useEffect(() => {
    if (!session?.access_token) {
      setLoading(false);
      return;
    }
    refresh();
  }, [session?.access_token, refresh]);

  // Auto-refresh on window focus
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [refresh]);

  const checkIn = useCallback(async (): Promise<DailyCheckInResponse | null> => {
    const token = accessTokenRef.current;
    if (!token) return null;
    try {
      const result = await checkInDailyCredits(token);
      await refresh();
      return result;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to check in for daily credits",
      );
      return null;
    }
  }, [refresh]);

  return {
    balance: data?.balance ?? 0,
    plan: data?.plan ?? "free",
    limits: data?.limits ?? null,
    dailyCheckIn: data?.dailyCheckIn ?? {
      claimed: data?.dailyClaimed ?? false,
      amount: null,
    },
    loading,
    error,
    refresh,
    checkIn,
  };
}
