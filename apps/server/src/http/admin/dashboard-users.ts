import { createHmac, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  adminAdjustCreditsRequestSchema,
  adminCreatePromoCodeRequestSchema,
  adminSetRoleRequestSchema,
  adminUpdateUserPlanRequestSchema,
  adminUpdateUserStatusRequestSchema,
} from "@loomic/shared";

import type { AdminGuard } from "../../features/admin/admin-auth.js";
import { writeAuditLog } from "../../features/admin/admin-auth.js";
import type { CreditService } from "../../features/credits/credit-service.js";
import type { AdminSupabaseClient } from "../../supabase/admin.js";

export type AdminRouteDeps = {
  guard: AdminGuard;
  getAdminClient: () => AdminSupabaseClient;
  creditService?: CreditService;
};

export async function registerAdminDashboardAndUserRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
) {
  // ── 1. Dashboard Overview ─────────────────────────────────────────────────
  app.get("/api/admin/dashboard", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "dashboard:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const [
      profilesCount,
      newUsersRes,
      suspendedCount,
      paidSubsCount,
      projectsCount,
      balancesRes,
      spent7dRes,
      jobs24hRes,
      jobsActiveRes,
      modelsCount,
      templatesCount,
    ] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }),
      db.from("profiles").select("created_at").gte("created_at", sevenDaysAgo),
      db
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("status", "suspended"),
      db
        .from("subscriptions")
        .select("id", { count: "exact", head: true })
        .neq("plan", "free"),
      db.from("projects").select("id", { count: "exact", head: true }),
      db.from("credit_balances").select("balance"),
      db
        .from("credit_transactions")
        .select("amount")
        .eq("transaction_type", "generation_deduct")
        .gte("created_at", sevenDaysAgo),
      db
        .from("background_jobs")
        .select("job_type, status")
        .gte("created_at", oneDayAgo),
      db
        .from("background_jobs")
        .select("status")
        .in("status", ["queued", "running"]),
      db
        .from("model_catalog")
        .select("id", { count: "exact", head: true })
        .eq("is_enabled", true),
      db
        .from("brand_kit_templates")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    const totalCreditsBalance = (balancesRes.data ?? []).reduce(
      (sum: number, row: { balance?: number }) => sum + Number(row.balance ?? 0),
      0,
    );
    const creditsSpent7d = (spent7dRes.data ?? []).reduce(
      (sum: number, row: { amount?: number }) => sum + Math.abs(Number(row.amount ?? 0)),
      0,
    );

    // Build 7-day signup series
    const dayCounts = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      dayCounts.set(d, 0);
    }
    for (const row of newUsersRes.data ?? []) {
      const day = String(row.created_at ?? "").slice(0, 10);
      if (dayCounts.has(day)) {
        dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
      }
    }

    const jobs24h = (jobs24hRes.data ?? []) as Array<{
      job_type: string;
      status: string;
    }>;
    const jobsFailed24h = jobs24h.filter((j) => j.status === "failed").length;
    const activeJobs = (jobsActiveRes.data ?? []) as Array<{ status: string }>;
    const jobsRunning = activeJobs.filter((j) => j.status === "running").length;
    const jobsQueued = activeJobs.filter((j) => j.status === "queued").length;

    const breakdownMap = new Map<
      string,
      { jobType: string; completed: number; failed: number; running: number }
    >();
    for (const j of jobs24h) {
      const entry = breakdownMap.get(j.job_type) ?? {
        jobType: j.job_type,
        completed: 0,
        failed: 0,
        running: 0,
      };
      if (j.status === "completed") entry.completed += 1;
      else if (j.status === "failed") entry.failed += 1;
      else if (j.status === "running" || j.status === "queued") entry.running += 1;
      breakdownMap.set(j.job_type, entry);
    }

    return reply.code(200).send({
      totalUsers: profilesCount.count ?? 0,
      newUsers7d: (newUsersRes.data ?? []).length,
      suspendedUsers: suspendedCount.count ?? 0,
      paidWorkspaces: paidSubsCount.count ?? 0,
      totalProjects: projectsCount.count ?? 0,
      totalCreditsBalance,
      creditsSpent7d,
      jobsTotal24h: jobs24h.length,
      jobsFailed24h,
      jobsRunning,
      jobsQueued,
      activeModels: modelsCount.count ?? 0,
      activeBrandTemplates: templatesCount.count ?? 0,
      recentDailySignups: [...dayCounts.entries()].map(([date, count]) => ({
        date,
        count,
      })),
      recentJobBreakdown: [...breakdownMap.values()],
    });
  });

  // ── 2. Users Management ───────────────────────────────────────────────────
  app.get("/api/admin/users", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "users:read");
    if (!ctx) return;

    const q = request.query as {
      search?: string;
      status?: string;
      role?: string;
      limit?: string;
      offset?: string;
    };
    const limit = Math.min(Math.max(Number(q.limit) || 30, 1), 100);
    const offset = Math.max(Number(q.offset) || 0, 0);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;

    let query = db
      .from("profiles")
      .select(
        "id, email, display_name, avatar_url, status, suspended_reason, created_at, last_seen_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (q.search?.trim()) {
      const s = q.search.trim();
      query = query.or(`email.ilike.%${s}%,display_name.ilike.%${s}%`);
    }
    if (q.status === "active" || q.status === "suspended") {
      query = query.eq("status", q.status);
    }

    const { data: profiles, count, error } = await query;
    if (error) {
      return reply.code(500).send({
        error: { code: "admin_query_failed", message: error.message },
      });
    }

    const userIds = (profiles ?? []).map((p: { id: string }) => p.id);
    if (userIds.length === 0) {
      return reply.code(200).send({ users: [], total: count ?? 0 });
    }

    const [rolesRes, workspacesRes] = await Promise.all([
      db.from("platform_roles").select("user_id, role").in("user_id", userIds),
      db
        .from("workspaces")
        .select("id, owner_user_id")
        .eq("type", "personal")
        .in("owner_user_id", userIds),
    ]);

    const roleByUser = new Map<string, string>();
    for (const r of rolesRes.data ?? []) {
      roleByUser.set(r.user_id, r.role);
    }

    const wsByUser = new Map<string, string>();
    const wsIds: string[] = [];
    for (const w of workspacesRes.data ?? []) {
      wsByUser.set(w.owner_user_id, w.id);
      wsIds.push(w.id);
    }

    const [subsRes, balancesRes, projectsRes] =
      wsIds.length > 0
        ? await Promise.all([
            db
              .from("subscriptions")
              .select("workspace_id, plan")
              .in("workspace_id", wsIds),
            db
              .from("credit_balances")
              .select("workspace_id, balance")
              .in("workspace_id", wsIds),
            db
              .from("projects")
              .select("workspace_id")
              .in("workspace_id", wsIds),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];

    const planByWs = new Map<string, string>();
    for (const s of subsRes.data ?? []) planByWs.set(s.workspace_id, s.plan);

    const balanceByWs = new Map<string, number>();
    for (const b of balancesRes.data ?? []) {
      balanceByWs.set(b.workspace_id, Number(b.balance ?? 0));
    }

    const projectCountByWs = new Map<string, number>();
    for (const p of projectsRes.data ?? []) {
      projectCountByWs.set(
        p.workspace_id,
        (projectCountByWs.get(p.workspace_id) ?? 0) + 1,
      );
    }

    let users = (profiles ?? []).map((p: Record<string, unknown>) => {
      const id = String(p.id);
      const workspaceId = wsByUser.get(id) ?? null;
      return {
        id,
        email: String(p.email ?? ""),
        displayName: String(p.display_name ?? "未命名"),
        avatarUrl: p.avatar_url ? String(p.avatar_url) : null,
        status: (p.status as "active" | "suspended") ?? "active",
        suspendedReason: p.suspended_reason ? String(p.suspended_reason) : null,
        platformRole: roleByUser.get(id) ?? "user",
        workspaceId,
        plan: workspaceId ? planByWs.get(workspaceId) ?? "free" : "free",
        creditBalance: workspaceId ? balanceByWs.get(workspaceId) ?? 0 : 0,
        projectCount: workspaceId ? projectCountByWs.get(workspaceId) ?? 0 : 0,
        createdAt: String(p.created_at),
        lastSeenAt: p.last_seen_at ? String(p.last_seen_at) : null,
      };
    });

    if (q.role && q.role !== "all") {
      users = users.filter((u: { platformRole: string }) => u.platformRole === q.role);
    }

    return reply.code(200).send({ users, total: count ?? users.length });
  });

  app.patch<{ Params: { userId: string } }>(
    "/api/admin/users/:userId/status",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "users:suspend");
      if (!ctx) return;

      const parsed = adminUpdateUserStatusRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: { code: "validation_error", message: parsed.error.message } });
      }

      const { userId } = request.params;
      if (userId === ctx.user.id) {
        return reply.code(400).send({
          error: { code: "invalid_operation", message: "Cannot suspend your own account." },
        });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data: before } = await db
        .from("profiles")
        .select("status, suspended_reason")
        .eq("id", userId)
        .maybeSingle();

      const updatePayload =
        parsed.data.status === "suspended"
          ? {
              status: "suspended",
              suspended_reason: parsed.data.reason ?? "Suspended by administrator",
              suspended_at: new Date().toISOString(),
            }
          : {
              status: "active",
              suspended_reason: null,
              suspended_at: null,
            };

      const { error } = await db
        .from("profiles")
        .update(updatePayload)
        .eq("id", userId);

      if (error) {
        return reply
          .code(500)
          .send({ error: { code: "update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: parsed.data.status === "suspended" ? "user.suspend" : "user.unsuspend",
        targetType: "user",
        targetId: userId,
        beforeState: before,
        afterState: updatePayload,
        reason: parsed.data.reason ?? null,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true, status: parsed.data.status });
    },
  );

  app.patch<{ Params: { userId: string } }>(
    "/api/admin/users/:userId/role",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "roles:manage");
      if (!ctx) return;

      const parsed = adminSetRoleRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: { code: "validation_error", message: parsed.error.message } });
      }

      const { userId } = request.params;
      if (userId === ctx.user.id && parsed.data.role !== "super_admin") {
        return reply.code(400).send({
          error: {
            code: "invalid_operation",
            message: "Cannot downgrade your own super_admin role.",
          },
        });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;
      const { data: before } = await db
        .from("platform_roles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (parsed.data.role === "user") {
        const { error } = await db
          .from("platform_roles")
          .delete()
          .eq("user_id", userId);
        if (error) {
          return reply
            .code(500)
            .send({ error: { code: "update_failed", message: error.message } });
        }
      } else {
        const { error } = await db.from("platform_roles").upsert(
          {
            user_id: userId,
            role: parsed.data.role,
            note: parsed.data.note ?? null,
            granted_by: ctx.user.id,
          },
          { onConflict: "user_id" },
        );
        if (error) {
          return reply
            .code(500)
            .send({ error: { code: "update_failed", message: error.message } });
        }
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "user.set_role",
        targetType: "user",
        targetId: userId,
        beforeState: before,
        afterState: { role: parsed.data.role },
        reason: parsed.data.note ?? null,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true, role: parsed.data.role });
    },
  );

  // ── 3. Credits, Plans & Billing ───────────────────────────────────────────
  app.post("/api/admin/credits/adjust", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "credits:adjust");
    if (!ctx) return;

    const parsed = adminAdjustCreditsRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    // Support role cap: max +-2000 credits per adjustment
    if (ctx.role === "support" && Math.abs(parsed.data.amount) > 2000) {
      return reply.code(403).send({
        error: {
          code: "forbidden",
          message: "Support role adjustment is capped at 2,000 credits per operation.",
        },
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db.rpc("admin_adjust_credits", {
      p_workspace_id: parsed.data.workspaceId,
      p_actor_user_id: ctx.user.id,
      p_amount: parsed.data.amount,
      p_transaction_type: parsed.data.transactionType,
      p_description: parsed.data.reason,
      p_metadata: { actor_email: ctx.user.email, actor_role: ctx.role },
    });

    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "credit_adjust_failed", message: error.message } });
    }

    const row = Array.isArray(data) ? data[0] : data;

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "credits.adjust",
      targetType: "workspace",
      targetId: parsed.data.workspaceId,
      afterState: {
        amount: parsed.data.amount,
        newBalance: row?.new_balance,
        transactionId: row?.transaction_id,
      },
      reason: parsed.data.reason,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(200).send({
      ok: true,
      newBalance: Number(row?.new_balance ?? 0),
      transactionId: row?.transaction_id ?? null,
    });
  });

  app.post("/api/admin/credits/set-plan", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "credits:plan");
    if (!ctx) return;

    const parsed = adminUpdateUserPlanRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data: before } = await db
      .from("subscriptions")
      .select("plan")
      .eq("workspace_id", parsed.data.workspaceId)
      .maybeSingle();

    const { error } = await db.from("subscriptions").upsert(
      {
        workspace_id: parsed.data.workspaceId,
        plan: parsed.data.plan,
      },
      { onConflict: "workspace_id" },
    );

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "plan_update_failed", message: error.message } });
    }

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "credits.set_plan",
      targetType: "workspace",
      targetId: parsed.data.workspaceId,
      beforeState: before,
      afterState: { plan: parsed.data.plan },
      reason: parsed.data.reason,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(200).send({ ok: true, plan: parsed.data.plan });
  });

  app.get("/api/admin/billing/transactions", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "billing:read");
    if (!ctx) return;

    const q = request.query as { type?: string; limit?: string };
    const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    let query = db
      .from("credit_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (q.type && q.type !== "all") {
      query = query.eq("transaction_type", q.type);
    }

    const { data, error } = await query;
    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "query_failed", message: error.message } });
    }

    return reply.code(200).send({ transactions: data ?? [] });
  });

  // ── 4. Promo Codes ────────────────────────────────────────────────────────
  app.get("/api/admin/promo-codes", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "promo:read");
    if (!ctx) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db
      .from("promo_codes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "query_failed", message: error.message } });
    }

    const items = (data ?? []).map((row: Record<string, unknown>) => ({
      code: String(row.code),
      credits: Number(row.credits),
      maxUses: Number(row.max_uses),
      usedCount: Number(row.used_count),
      note: row.note ? String(row.note) : null,
      expiresAt: row.expires_at ? String(row.expires_at) : null,
      isActive: Boolean(row.is_active),
      createdAt: String(row.created_at),
    }));

    return reply.code(200).send({ promoCodes: items });
  });

  app.post("/api/admin/promo-codes", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "promo:write");
    if (!ctx) return;

    const parsed = adminCreatePromoCodeRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    const { code, prefix, count, credits, maxUses, note, expiresAt } = parsed.data;
    const rows = [];

    if (code && count === 1) {
      rows.push({
        code: code.toUpperCase(),
        credits,
        max_uses: maxUses,
        note: note ?? null,
        expires_at: expiresAt ?? null,
        created_by: ctx.user.id,
      });
    } else {
      const pfx = (prefix || "LOOM").toUpperCase();
      for (let i = 0; i < count; i++) {
        const rand = randomBytes(4).toString("hex").toUpperCase();
        rows.push({
          code: `${pfx}-${rand}`,
          credits,
          max_uses: maxUses,
          note: note ?? null,
          expires_at: expiresAt ?? null,
          created_by: ctx.user.id,
        });
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = deps.getAdminClient() as any;
    const { data, error } = await db.from("promo_codes").insert(rows).select("*");
    if (error) {
      return reply
        .code(400)
        .send({ error: { code: "promo_create_failed", message: error.message } });
    }

    await writeAuditLog(deps.getAdminClient(), {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.role,
      action: "promo.create",
      targetType: "promo_code",
      targetId: rows.map((r) => r.code).join(","),
      afterState: { count: rows.length, credits, maxUses },
      reason: note ?? null,
      ipAddress: ctx.ipAddress,
    });

    return reply.code(201).send({ promoCodes: data ?? [] });
  });

  app.patch<{ Params: { code: string } }>(
    "/api/admin/promo-codes/:code",
    async (request, reply) => {
      const ctx = await deps.guard.requireAdmin(request, reply, "promo:write");
      if (!ctx) return;

      const body = request.body as { isActive?: boolean; maxUses?: number; note?: string };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = deps.getAdminClient() as any;

      const patch: Record<string, unknown> = {};
      if (typeof body.isActive === "boolean") patch.is_active = body.isActive;
      if (typeof body.maxUses === "number") patch.max_uses = body.maxUses;
      if (typeof body.note === "string") patch.note = body.note;

      const { error } = await db
        .from("promo_codes")
        .update(patch)
        .eq("code", request.params.code);

      if (error) {
        return reply
          .code(400)
          .send({ error: { code: "promo_update_failed", message: error.message } });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "promo.update",
        targetType: "promo_code",
        targetId: request.params.code,
        afterState: patch,
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({ ok: true });
    },
  );

  // Sync generated promo codes directly to 16688.com.cn card stock via Open API
  // Spec: https://www.16688.com.cn/api/purchase/docs/
  app.post("/api/admin/promo-codes/sync-16688", async (request, reply) => {
    const ctx = await deps.guard.requireAdmin(request, reply, "promo:write");
    if (!ctx) return;

    const body = (request.body ?? {}) as {
      appId?: string;
      appSecret?: string;
      goodsNo?: string;
      codes?: string[];
      apiBase?: string;
    };
    const appId = body.appId?.trim() ?? "";
    const appSecret = body.appSecret?.trim() ?? "";
    const goodsNo = body.goodsNo?.trim() ?? "";
    const codes = Array.isArray(body.codes)
      ? body.codes.map((c) => String(c).trim()).filter(Boolean)
      : [];

    if (!appId || !appSecret || !goodsNo || codes.length === 0) {
      return reply.code(400).send({
        error: {
          code: "validation_error",
          message: "请完整填写 app_id、app_secret、商品编号 goods_no 及待上传的兑换码列表。",
        },
      });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = randomBytes(12).toString("hex");
    const params: Record<string, string | number> = {
      app_id: appId,
      content: codes.join("\n"),
      expire_time: 0,
      first: 0,
      goods_no: goodsNo,
      nonce,
      remove_repeat: 1,
      split_type: 1,
      timestamp,
    };

    const paramString = Object.keys(params)
      .sort()
      .map((k) => `${k}=${String(params[k])}`)
      .join("&");
    const signPayload = `POST\nstocksecretbatch\nadd\n${paramString}`;
    const sign = createHmac("sha256", appSecret).update(signPayload).digest("hex");

    const base = (body.apiBase?.trim() || "https://www.16688.com.cn").replace(/\/+$/, "");
    try {
      const res = await fetch(`${base}/openApi/stockSecretBatch/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...params, sign }),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => null)) as {
        code?: number;
        msg?: string;
        data?: {
          goods_no?: string;
          import_count?: number;
          stock_dup_count?: number;
          available_quantity?: number;
        };
      } | null;

      if (!res.ok || !json || json.code !== 1) {
        return reply.code(400).send({
          error: {
            code: "sync_16688_failed",
            message: json?.msg || `16688 接口返回异常 (HTTP ${res.status})`,
          },
        });
      }

      await writeAuditLog(deps.getAdminClient(), {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.role,
        action: "promo.sync_16688",
        targetType: "promo_code",
        targetId: goodsNo,
        afterState: {
          goodsNo,
          submitted: codes.length,
          importCount: json.data?.import_count ?? codes.length,
          availableQuantity: json.data?.available_quantity,
        },
        ipAddress: ctx.ipAddress,
      });

      return reply.code(200).send({
        ok: true,
        importCount: json.data?.import_count ?? codes.length,
        stockDupCount: json.data?.stock_dup_count ?? 0,
        availableQuantity: json.data?.available_quantity ?? null,
      });
    } catch (err) {
      return reply.code(500).send({
        error: {
          code: "sync_16688_failed",
          message: err instanceof Error ? err.message : "连接 16688 平台超时",
        },
      });
    }
  });
}
