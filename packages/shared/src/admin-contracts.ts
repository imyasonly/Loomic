import { z } from "zod";

// ── Platform RBAC ────────────────────────────────────────────────────────────

export const platformRoleSchema = z.enum([
  "user",
  "support",
  "operator",
  "super_admin",
]);
export type PlatformRole = z.infer<typeof platformRoleSchema>;

export const adminRoleSchema = z.enum(["support", "operator", "super_admin"]);
export type AdminRole = z.infer<typeof adminRoleSchema>;

export const adminPermissionSchema = z.enum([
  "dashboard:read",
  "users:read",
  "users:write",
  "users:suspend",
  "billing:read",
  "credits:adjust",
  "credits:plan",
  "promo:read",
  "promo:write",
  "content:read",
  "content:write",
  "skills:read",
  "skills:write",
  "brand_templates:read",
  "brand_templates:write",
  "models:read",
  "models:write",
  "credentials:read",
  "credentials:write",
  "jobs:read",
  "jobs:write",
  "system:read",
  "system:write",
  "roles:manage",
  "audit:read",
]);
export type AdminPermission = z.infer<typeof adminPermissionSchema>;

export const ROLE_PERMISSIONS: Record<PlatformRole, readonly AdminPermission[]> = {
  user: [],
  support: [
    "dashboard:read",
    "users:read",
    "billing:read",
    "credits:adjust",
    "promo:read",
    "jobs:read",
    "jobs:write",
    "audit:read",
  ],
  operator: [
    "dashboard:read",
    "users:read",
    "users:write",
    "users:suspend",
    "billing:read",
    "credits:adjust",
    "credits:plan",
    "promo:read",
    "promo:write",
    "content:read",
    "content:write",
    "skills:read",
    "skills:write",
    "brand_templates:read",
    "brand_templates:write",
    "models:read",
    "jobs:read",
    "jobs:write",
    "system:read",
    "system:write",
    "audit:read",
  ],
  super_admin: [
    "dashboard:read",
    "users:read",
    "users:write",
    "users:suspend",
    "billing:read",
    "credits:adjust",
    "credits:plan",
    "promo:read",
    "promo:write",
    "content:read",
    "content:write",
    "skills:read",
    "skills:write",
    "brand_templates:read",
    "brand_templates:write",
    "models:read",
    "models:write",
    "credentials:read",
    "credentials:write",
    "jobs:read",
    "jobs:write",
    "system:read",
    "system:write",
    "roles:manage",
    "audit:read",
  ],
};

export function resolveRolePermissions(
  role: PlatformRole,
  customPermissions: readonly string[] = [],
): AdminPermission[] {
  const base = new Set<AdminPermission>(ROLE_PERMISSIONS[role] ?? []);
  for (const perm of customPermissions) {
    const parsed = adminPermissionSchema.safeParse(perm);
    if (parsed.success) {
      base.add(parsed.data);
    }
  }
  return [...base];
}

export function isAdminRole(role: PlatformRole | undefined | null): boolean {
  return role === "support" || role === "operator" || role === "super_admin";
}

// ── Global Announcement ──────────────────────────────────────────────────────

export const globalAnnouncementSchema = z.object({
  enabled: z.boolean().default(false),
  message: z.string().default(""),
  level: z.enum(["info", "warning", "success"]).default("info"),
  linkUrl: z.string().optional().default(""),
});
export type GlobalAnnouncement = z.infer<typeof globalAnnouncementSchema>;

// ── Admin Dashboard ──────────────────────────────────────────────────────────

export const adminDashboardStatsSchema = z.object({
  totalUsers: z.number().int(),
  newUsers7d: z.number().int(),
  suspendedUsers: z.number().int(),
  paidWorkspaces: z.number().int(),
  totalProjects: z.number().int(),
  totalCreditsBalance: z.number().int(),
  creditsSpent7d: z.number().int(),
  jobsTotal24h: z.number().int(),
  jobsFailed24h: z.number().int(),
  jobsRunning: z.number().int(),
  jobsQueued: z.number().int(),
  activeModels: z.number().int(),
  activeBrandTemplates: z.number().int(),
  recentDailySignups: z.array(
    z.object({
      date: z.string(),
      count: z.number().int(),
    }),
  ),
  recentJobBreakdown: z.array(
    z.object({
      jobType: z.string(),
      completed: z.number().int(),
      failed: z.number().int(),
      running: z.number().int(),
    }),
  ),
});
export type AdminDashboardStats = z.infer<typeof adminDashboardStatsSchema>;

// ── Admin Users ──────────────────────────────────────────────────────────────

export const adminUserListItemSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  status: z.enum(["active", "suspended"]),
  suspendedReason: z.string().nullable(),
  platformRole: platformRoleSchema,
  workspaceId: z.string().uuid().nullable(),
  plan: z.string(),
  creditBalance: z.number().int(),
  projectCount: z.number().int(),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type AdminUserListItem = z.infer<typeof adminUserListItemSchema>;

export const adminAdjustCreditsRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  amount: z.number().int().refine((v) => v !== 0, "Amount must be non-zero"),
  transactionType: z.enum(["admin_adjustment", "bonus"]).default("admin_adjustment"),
  reason: z.string().trim().min(1, "Reason is required").max(500),
});
export type AdminAdjustCreditsRequest = z.infer<typeof adminAdjustCreditsRequestSchema>;

export const adminUpdateUserStatusRequestSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(500).optional(),
});

export const adminUpdateUserPlanRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  plan: z.enum(["free", "starter", "pro", "ultra", "business"]),
  reason: z.string().trim().min(1).max(500),
});

export const adminSetRoleRequestSchema = z.object({
  role: platformRoleSchema,
  note: z.string().trim().max(500).optional(),
});

// ── Promo Codes ──────────────────────────────────────────────────────────────

export const promoCodeItemSchema = z.object({
  code: z.string(),
  credits: z.number().int(),
  maxUses: z.number().int(),
  usedCount: z.number().int(),
  note: z.string().nullable(),
  expiresAt: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
});
export type PromoCodeItem = z.infer<typeof promoCodeItemSchema>;

export const adminCreatePromoCodeRequestSchema = z.object({
  code: z.string().trim().min(3).max(40).optional(),
  prefix: z.string().trim().max(12).optional(),
  count: z.number().int().min(1).max(50).default(1),
  credits: z.number().int().min(1).max(1_000_000),
  maxUses: z.number().int().min(1).max(100_000).default(1),
  note: z.string().trim().max(200).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const redeemPromoCodeRequestSchema = z.object({
  code: z.string().trim().min(1).max(64),
});

// ── Dynamic Models & Credentials ─────────────────────────────────────────────

export const modelCapabilitySchema = z.enum(["llm", "image", "video"]);
export type ModelCapability = z.infer<typeof modelCapabilitySchema>;

export const modelCatalogItemSchema = z.object({
  id: z.string().min(1),
  capability: modelCapabilitySchema,
  provider: z.string().min(1),
  displayName: z.string().min(1),
  description: z.string().default(""),
  creditCost: z.number().int().min(0).default(0),
  minPlan: z.enum(["free", "starter", "pro", "ultra", "business"]).default("free"),
  isEnabled: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  config: z.record(z.unknown()).default({}),
  updatedAt: z.string().optional(),
});
export type ModelCatalogItem = z.infer<typeof modelCatalogItemSchema>;

export const adminUpsertModelRequestSchema = modelCatalogItemSchema.omit({
  updatedAt: true,
});

export const providerCredentialItemSchema = z.object({
  id: z.string().uuid(),
  provider: z.string(),
  label: z.string(),
  baseUrl: z.string().nullable(),
  keyHint: z.string(),
  isActive: z.boolean(),
  priority: z.number().int(),
  extraConfig: z.record(z.unknown()),
  updatedAt: z.string(),
});
export type ProviderCredentialItem = z.infer<typeof providerCredentialItemSchema>;

export const adminCreateCredentialRequestSchema = z.object({
  provider: z.string().trim().min(1),
  label: z.string().trim().min(1).max(120),
  apiKey: z.string().trim().min(1),
  baseUrl: z.string().trim().optional().nullable(),
  isActive: z.boolean().default(true),
  priority: z.number().int().default(0),
  extraConfig: z.record(z.unknown()).default({}),
});

export const adminUpdateCredentialRequestSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  apiKey: z.string().trim().min(1).optional(),
  baseUrl: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
  priority: z.number().int().optional(),
  extraConfig: z.record(z.unknown()).optional(),
});

// ── Brand Kit Templates ──────────────────────────────────────────────────────

export const brandKitTemplateAssetSchema = z.object({
  assetType: z.enum(["color", "font", "logo", "image"]),
  displayName: z.string().default(""),
  role: z.string().nullable().optional(),
  textContent: z.string().nullable().optional(),
  fileUrl: z.string().nullable().optional(),
  metadata: z.record(z.unknown()).optional().default({}),
});
export type BrandKitTemplateAsset = z.infer<typeof brandKitTemplateAssetSchema>;

export const brandKitTemplateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().default(""),
  category: z.string().default("general"),
  coverUrl: z.string().nullable(),
  guidanceText: z.string().nullable(),
  assets: z.array(brandKitTemplateAssetSchema),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  sortOrder: z.number().int(),
  usageCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BrandKitTemplate = z.infer<typeof brandKitTemplateSchema>;

export const adminUpsertBrandTemplateRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  category: z.string().trim().min(1).max(60).default("general"),
  coverUrl: z.string().trim().nullable().optional(),
  guidanceText: z.string().nullable().optional(),
  assets: z.array(brandKitTemplateAssetSchema).default([]),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
});

// ── Audit Log Item ───────────────────────────────────────────────────────────

export const adminAuditLogItemSchema = z.object({
  id: z.string().uuid(),
  actorUserId: z.string().uuid(),
  actorEmail: z.string().nullable(),
  actorRole: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  beforeState: z.unknown().nullable(),
  afterState: z.unknown().nullable(),
  reason: z.string().nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.string(),
});
export type AdminAuditLogItem = z.infer<typeof adminAuditLogItemSchema>;
