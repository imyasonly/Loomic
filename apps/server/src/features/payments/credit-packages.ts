// @credits-system — Credit purchase packages (1 CNY = 10 credits), overridable via system_settings
import type { AdminSupabaseClient } from "../../supabase/admin.js";

export type CreditPackage = {
  id: string;
  amountCny: number;
  credits: number;
  badge?: string | null;
};

export const DEFAULT_CREDIT_PACKAGES: CreditPackage[] = [
  { id: "p10", amountCny: 10, credits: 100 },
  { id: "p30", amountCny: 30, credits: 300 },
  { id: "p50", amountCny: 50, credits: 500, badge: "热门" },
  { id: "p100", amountCny: 100, credits: 1000, badge: "超值" },
  { id: "p200", amountCny: 200, credits: 2000 },
  { id: "p500", amountCny: 500, credits: 5000 },
];

function sanitizePackages(raw: unknown): CreditPackage[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: CreditPackage[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const amountCny = Number(row.amountCny ?? row.amount_cny);
    const credits = Math.floor(Number(row.credits));
    if (
      !id ||
      seenIds.has(id) ||
      !Number.isFinite(amountCny) ||
      amountCny <= 0 ||
      !Number.isFinite(credits) ||
      credits <= 0
    ) {
      continue;
    }
    seenIds.add(id);
    const badge =
      typeof row.badge === "string" && row.badge.trim()
        ? row.badge.trim()
        : null;
    out.push({
      id,
      amountCny: Math.round(amountCny * 100) / 100,
      credits,
      badge,
    });
  }
  return out.length > 0 ? out : null;
}

/**
 * Load credit purchase packages. Reads optional `billing.credit_packages`
 * system setting (`[{ id, amountCny, credits, badge? }]`), falling back to
 * the defaults above when missing or invalid.
 */
export async function loadCreditPackages(
  getAdminClient?: () => AdminSupabaseClient,
): Promise<CreditPackage[]> {
  if (!getAdminClient) return DEFAULT_CREDIT_PACKAGES;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = getAdminClient() as any;
    const { data } = await db
      .from("system_settings")
      .select("key, value")
      .eq("key", "billing.credit_packages")
      .maybeSingle();
    if (data?.value) {
      const raw =
        typeof data.value === "string"
          ? (JSON.parse(data.value) as unknown)
          : (data.value as unknown);
      const parsed = sanitizePackages(raw);
      if (parsed) return parsed;
    }
  } catch {
    // Fall back to defaults
  }
  return DEFAULT_CREDIT_PACKAGES;
}
