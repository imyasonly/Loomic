import type {
  AdminAdjustCreditsRequest,
  AdminAuditLogItem,
  AdminDashboardStats,
  AdminUserListItem,
  BrandKitTemplate,
  ModelCatalogItem,
  PlatformRole,
  PromoCodeItem,
  ProviderCredentialItem,
} from "@loomic/shared";

import { getServerBaseUrl } from "./env";
import { ApiApplicationError, ApiAuthError } from "./server-api";

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function authJsonHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };
}

async function parseOrThrow<T>(response: Response): Promise<T> {
  if (response.status === 401) throw new ApiAuthError();
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiApplicationError(
      body?.error?.code ?? "admin_error",
      body?.error?.message ?? `Request failed (${response.status})`,
    );
  }
  return (await response.json()) as T;
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export async function fetchAdminDashboard(token: string): Promise<AdminDashboardStats> {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/dashboard`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<AdminDashboardStats>(res);
}

// ── Users ────────────────────────────────────────────────────────────────────

export async function fetchAdminUsers(
  token: string,
  params?: {
    search?: string | undefined;
    status?: string | undefined;
    role?: string | undefined;
    limit?: number | undefined;
    offset?: number | undefined;
  },
): Promise<{ users: AdminUserListItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.status) qs.set("status", params.status);
  if (params?.role) qs.set("role", params.role);
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const res = await fetch(`${getServerBaseUrl()}/api/admin/users?${qs.toString()}`, {
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

export async function updateAdminUserStatus(
  token: string,
  userId: string,
  payload: { status: "active" | "suspended"; reason?: string | undefined },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/users/${userId}/status`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ ok: true; status: string }>(res);
}

export async function updateAdminUserRole(
  token: string,
  userId: string,
  payload: { role: PlatformRole; note?: string },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/users/${userId}/role`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ ok: true; role: PlatformRole }>(res);
}

// ── Credits, Plans & Promo Codes ─────────────────────────────────────────────

export async function adjustAdminCredits(
  token: string,
  payload: AdminAdjustCreditsRequest,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credits/adjust`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ ok: true; newBalance: number; transactionId: string | null }>(res);
}

export async function setAdminWorkspacePlan(
  token: string,
  payload: {
    workspaceId: string;
    plan: "free" | "starter" | "pro" | "ultra" | "business";
    reason: string;
  },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credits/set-plan`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ ok: true; plan: string }>(res);
}

export async function fetchAdminTransactions(token: string, type = "all") {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/billing/transactions?type=${encodeURIComponent(type)}&limit=100`,
    { headers: authHeaders(token) },
  );
  return parseOrThrow<{ transactions: Array<Record<string, unknown>> }>(res);
}

export async function fetchAdminPromoCodes(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/promo-codes`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ promoCodes: PromoCodeItem[] }>(res);
}

export async function createAdminPromoCodes(
  token: string,
  payload: {
    code?: string | undefined;
    prefix?: string | undefined;
    count: number;
    credits: number;
    maxUses: number;
    note?: string | undefined;
    expiresAt?: string | null | undefined;
  },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/promo-codes`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ promoCodes: Array<Record<string, unknown>> }>(res);
}

export async function toggleAdminPromoCode(
  token: string,
  code: string,
  isActive: boolean,
) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/promo-codes/${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ isActive }),
    },
  );
  return parseOrThrow<{ ok: true }>(res);
}

export async function syncAdminPromoCodesTo16688(
  token: string,
  payload: {
    appId: string;
    appSecret: string;
    goodsNo: string;
    codes: string[];
  },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/promo-codes/sync-16688`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{
    ok: true;
    importCount: number;
    stockDupCount: number;
    availableQuantity: number | null;
  }>(res);
}

// ── Home Content & Skills & Brand Templates ──────────────────────────────────

export async function fetchAdminHomeContent(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/content/home`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{
    exampleCategories: Array<Record<string, unknown>>;
    examples: Array<Record<string, unknown>>;
    discoveryCategories: Array<Record<string, unknown>>;
    discoveryCases: Array<Record<string, unknown>>;
  }>(res);
}

export async function createAdminHomeExample(
  token: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/content/examples`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function updateAdminHomeExample(
  token: string,
  id: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/content/examples/${id}`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function deleteAdminHomeExample(token: string, id: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/content/examples/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

export async function createAdminDiscoveryCase(
  token: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/content/discovery`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function updateAdminDiscoveryCase(
  token: string,
  id: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/content/discovery/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: authJsonHeaders(token),
      body: JSON.stringify(payload),
    },
  );
  return parseOrThrow(res);
}

export async function deleteAdminDiscoveryCase(token: string, id: string) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/content/discovery/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  return parseOrThrow(res);
}

export async function fetchAdminSkills(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/skills`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ skills: Array<Record<string, unknown>> }>(res);
}

export async function updateAdminSkill(
  token: string,
  id: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/skills/${id}`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function deleteAdminSkill(token: string, id: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/skills/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

export async function fetchAdminBrandTemplates(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/brand-templates`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ templates: BrandKitTemplate[] }>(res);
}

export async function createAdminBrandTemplate(
  token: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/brand-templates`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ template: BrandKitTemplate }>(res);
}

export async function updateAdminBrandTemplate(
  token: string,
  id: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/brand-templates/${id}`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow<{ template: BrandKitTemplate }>(res);
}

export async function deleteAdminBrandTemplate(token: string, id: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/brand-templates/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

// ── Models & Provider Credentials ────────────────────────────────────────────

export async function fetchAdminModels(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/models`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ models: ModelCatalogItem[] }>(res);
}

export async function seedAdminDefaultModels(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/models/seed-defaults`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseOrThrow<{ ok: true; count: number }>(res);
}

export async function saveAdminModel(token: string, payload: ModelCatalogItem) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/models`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function deleteAdminModel(token: string, id: string) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/models/${encodeURIComponent(id)}`,
    { method: "DELETE", headers: authHeaders(token) },
  );
  return parseOrThrow(res);
}

export async function fetchAdminCredentials(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credentials`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ credentials: ProviderCredentialItem[] }>(res);
}

export async function createAdminCredential(
  token: string,
  payload: {
    provider: string;
    label: string;
    apiKey: string;
    baseUrl?: string | null;
    isActive?: boolean;
    priority?: number;
  },
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credentials`, {
    method: "POST",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function updateAdminCredential(
  token: string,
  id: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credentials/${id}`, {
    method: "PATCH",
    headers: authJsonHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseOrThrow(res);
}

export async function deleteAdminCredential(token: string, id: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credentials/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

export async function testAdminCredential(token: string, id: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/credentials/${id}/test`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseOrThrow<{
    ok: boolean;
    status: number;
    latencyMs: number;
    models?: string[];
    message: string;
  }>(res);
}

export async function importModelsFromCredential(token: string, id: string) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/credentials/${id}/import-models`,
    {
      method: "POST",
      headers: authHeaders(token),
    },
  );
  return parseOrThrow<{
    ok: true;
    count: number;
    models: string[];
  }>(res);
}

// ── Jobs, System Settings & Audit Logs ───────────────────────────────────────

export async function fetchAdminJobs(token: string, status = "all", jobType = "all") {
  const qs = new URLSearchParams({ status, jobType, limit: "100" });
  const res = await fetch(`${getServerBaseUrl()}/api/admin/jobs?${qs.toString()}`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{ jobs: Array<Record<string, unknown>> }>(res);
}

export async function cancelAdminJob(token: string, jobId: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/jobs/${jobId}/cancel`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseOrThrow(res);
}

export async function fetchAdminSystemSettings(token: string) {
  const res = await fetch(`${getServerBaseUrl()}/api/admin/system/settings`, {
    headers: authHeaders(token),
  });
  return parseOrThrow<{
    settings: Array<{ key: string; value: unknown; description?: string; updated_at: string }>;
  }>(res);
}

export async function saveAdminSystemSetting(
  token: string,
  key: string,
  value: unknown,
  description?: string,
) {
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/system/settings/${encodeURIComponent(key)}`,
    {
      method: "PUT",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ value, description }),
    },
  );
  return parseOrThrow(res);
}

export async function fetchAdminAuditLogs(token: string, action = "") {
  const qs = new URLSearchParams({ limit: "120" });
  if (action.trim()) qs.set("action", action.trim());
  const res = await fetch(
    `${getServerBaseUrl()}/api/admin/system/audit-logs?${qs.toString()}`,
    { headers: authHeaders(token) },
  );
  return parseOrThrow<{ logs: AdminAuditLogItem[] }>(res);
}
