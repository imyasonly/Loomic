// @credits-system — Model tier badge: always shows the minimum membership tier required by a model
"use client";

import { Lock } from "lucide-react";

const TIER_LABELS: Record<string, string> = {
  free: "Free",
  starter: "Starter",
  pro: "Pro",
  ultra: "Ultra",
  business: "Business",
};

const TIER_BADGE_STYLES: Record<string, string> = {
  free: "bg-muted text-muted-foreground",
  starter: "bg-accent/15 text-accent-foreground",
  pro: "bg-primary/10 text-foreground",
  ultra: "bg-primary/20 text-foreground",
  business: "bg-primary/20 text-foreground",
};

interface ModelTierBadgeProps {
  /** Minimum plan tier returned by the model list API (free / starter / pro / ultra / business) */
  minTier?: string | null | undefined;
  /** Whether the current user's plan is below the required tier */
  locked?: boolean | undefined;
  className?: string | undefined;
}

export function ModelTierBadge({
  minTier,
  locked = false,
  className,
}: ModelTierBadgeProps) {
  const tier = (minTier ?? "pro").toLowerCase();
  const label = TIER_LABELS[tier] ?? tier.toUpperCase();
  const style = TIER_BADGE_STYLES[tier] ?? TIER_BADGE_STYLES.free;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-px text-[9px] font-semibold uppercase leading-tight tracking-wider ${style} ${className ?? ""}`}
    >
      {locked && <Lock className="h-2.5 w-2.5" />}
      {label}
    </span>
  );
}
