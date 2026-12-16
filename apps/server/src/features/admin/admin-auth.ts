import type { FastifyReply, FastifyRequest } from "fastify";
import {
  isAdminRole,
  resolveRolePermissions,
  type AdminPermission,
  type PlatformRole,
} from "@loomic/shared";

import type { AdminSupabaseClient } from "../../supabase/admin.js";
import type {
  AuthenticatedUser,
  RequestAuthenticator,
} from "../../supabase/user.js";

export type AdminContext = {
  user: AuthenticatedUser;
  role: PlatformRole;
  permissions: AdminPermission[];
  ipAddress: string | null;
};

export type AuditLogInput = {
  actorUserId: string;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
};

/**
 * Resolve a user's platform role from `public.platform_roles`.
 * Auto-bootstraps `super_admin` if the user's email is listed in
 * `LOOMIC_BOOTSTRAP_ADMIN_EMAILS`.
 */
export async function resolveUserPlatformRole(
  adminClient: AdminSupabaseClient,
  user: Pick<AuthenticatedUser, "id" | "email">,
  bootstrapAdminEmails: readonly string[] = [],
): Promise<{ role: PlatformRole; permissions: AdminPermission[] }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = adminClient as any;

  const { data, error } = await db
    .from("platform_roles")
    .select("role, custom_permissions")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!error && data?.role) {
    const role = data.role as PlatformRole;
    const customPerms = Array.isArray(data.custom_permissions)
      ? (data.custom_permissions as string[])
      : [];
    return {
      role,
      permissions: resolveRolePermissions(role, customPerms),
    };
  }

  // Bootstrap initial super_admin from env list
  const normalizedEmail = user.email.trim().toLowerCase();
  if (
    normalizedEmail &&
    bootstrapAdminEmails.some((e) => e.trim().toLowerCase() === normalizedEmail)
  ) {
    await db.from("platform_roles").upsert(
      {
        user_id: user.id,
        role: "super_admin",
        note: "Bootstrapped via LOOMIC_BOOTSTRAP_ADMIN_EMAILS",
      },
      { onConflict: "user_id" },
    );
    return {
      role: "super_admin",
      permissions: resolveRolePermissions("super_admin"),
    };
  }

  return { role: "user", permissions: [] };
}

export async function writeAuditLog(
  adminClient: AdminSupabaseClient,
  input: AuditLogInput,
): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (adminClient as any).from("admin_audit_logs").insert({
      actor_user_id: input.actorUserId,
      actor_email: input.actorEmail ?? null,
      actor_role: input.actorRole,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId ?? null,
      before_state: input.beforeState ?? null,
      after_state: input.afterState ?? null,
      reason: input.reason ?? null,
      ip_address: input.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[admin-audit] Failed to write audit log:", err);
  }
}

export type AdminGuard = {
  requireAdmin(
    request: FastifyRequest,
    reply: FastifyReply,
    requiredPermission?: AdminPermission,
  ): Promise<AdminContext | null>;
};

export function createAdminGuard(options: {
  auth: RequestAuthenticator;
  getAdminClient: () => AdminSupabaseClient;
  bootstrapAdminEmails?: readonly string[] | undefined;
}): AdminGuard {
  const bootstrapEmails = options.bootstrapAdminEmails ?? [];

  return {
    async requireAdmin(request, reply, requiredPermission) {
      const user = await options.auth.authenticate(request);
      if (!user) {
        reply.code(401).send({
          error: {
            code: "unauthorized",
            message: "Missing or invalid bearer token.",
          },
        });
        return null;
      }

      const admin = options.getAdminClient();
      const { role, permissions } = await resolveUserPlatformRole(
        admin,
        user,
        bootstrapEmails,
      );

      if (!isAdminRole(role)) {
        reply.code(403).send({
          error: {
            code: "forbidden",
            message: "Admin privileges required.",
          },
        });
        return null;
      }

      if (requiredPermission && !permissions.includes(requiredPermission)) {
        reply.code(403).send({
          error: {
            code: "forbidden",
            message: `Missing required permission: ${requiredPermission}`,
          },
        });
        return null;
      }

      // Check whether admin user itself is suspended
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: profile } = await (admin as any)
        .from("profiles")
        .select("status")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.status === "suspended") {
        reply.code(403).send({
          error: {
            code: "account_suspended",
            message: "This account has been suspended.",
          },
        });
        return null;
      }

      const forwardedFor = request.headers["x-forwarded-for"];
      const ipAddress =
        typeof forwardedFor === "string"
          ? forwardedFor.split(",")[0]?.trim() ?? null
          : request.ip ?? null;

      return { user, role, permissions, ipAddress };
    },
  };
}
