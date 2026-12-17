import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import { hashPassword, signAccessToken, verifyPassword } from "../infra/jwt-auth.js";
import type { AdminSupabaseClient } from "../supabase/admin.js";
import type { RequestAuthenticator } from "../supabase/user.js";

const registerSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少需要 6 位"),
  displayName: z.string().trim().min(1).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址"),
  password: z.string().min(1, "请输入密码"),
});

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    getAdminClient: () => AdminSupabaseClient;
    jwtSecret: string;
    viewerService: ViewerService;
  },
) {
  app.post("/api/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "参数校验失败",
        },
      });
    }

    const email = parsed.data.email.toLowerCase();
    const displayName = parsed.data.displayName || email.split("@")[0] || "Creator";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;

    // Check registration policy from system_settings
    const { data: policyRow } = await db
      .from("system_settings")
      .select("value")
      .eq("key", "registration_policy")
      .maybeSingle();

    if (policyRow?.value && policyRow.value.enabled === false) {
      return reply.code(403).send({
        error: {
          code: "registration_closed",
          message: "当前暂未开放新用户注册，请联系管理员。",
        },
      });
    }

    const { data: existing } = await db
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (existing) {
      return reply.code(409).send({
        error: {
          code: "email_exists",
          message: "该邮箱已注册，请直接登录。",
        },
      });
    }

    const userId = randomUUID();
    const passwordHash = await hashPassword(parsed.data.password);

    const { error: insertError } = await db.from("users").insert({
      id: userId,
      email,
      password_hash: passwordHash,
      display_name: displayName,
      user_metadata: { display_name: displayName },
    });

    if (insertError) {
      return reply.code(500).send({
        error: { code: "register_failed", message: insertError.message },
      });
    }

    const accessToken = await signAccessToken(
      { sub: userId, email, displayName },
      options.jwtSecret,
    );

    // Bootstrap profile, workspace, membership, subscription, and credits immediately
    await options.viewerService.ensureViewer({
      id: userId,
      email,
      accessToken,
      userMetadata: { display_name: displayName },
    });

    return reply.code(201).send({
      access_token: accessToken,
      user: {
        id: userId,
        email,
        displayName,
        user_metadata: { display_name: displayName },
      },
    });
  });

  app.post("/api/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "参数校验失败",
        },
      });
    }

    const email = parsed.data.email.toLowerCase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;

    const { data: userRow } = await db
      .from("users")
      .select("id, email, password_hash, display_name, avatar_url")
      .eq("email", email)
      .maybeSingle();

    if (!userRow || !userRow.password_hash) {
      return reply.code(401).send({
        error: { code: "invalid_credentials", message: "邮箱或密码错误。" },
      });
    }

    const ok = await verifyPassword(parsed.data.password, String(userRow.password_hash));
    if (!ok) {
      return reply.code(401).send({
        error: { code: "invalid_credentials", message: "邮箱或密码错误。" },
      });
    }

    // Check account suspension
    const { data: profileRow } = await db
      .from("profiles")
      .select("status, suspended_reason")
      .eq("id", userRow.id)
      .maybeSingle();

    if (profileRow?.status === "suspended") {
      return reply.code(403).send({
        error: {
          code: "account_suspended",
          message: profileRow.suspended_reason
            ? `账号已被封禁：${profileRow.suspended_reason}`
            : "账号已被封禁，请联系管理员。",
        },
      });
    }

    const displayName = String(userRow.display_name ?? email.split("@")[0] ?? "Creator");
    const accessToken = await signAccessToken(
      { sub: String(userRow.id), email, displayName },
      options.jwtSecret,
    );

    return reply.code(200).send({
      access_token: accessToken,
      user: {
        id: String(userRow.id),
        email,
        displayName,
        avatarUrl: userRow.avatar_url ?? null,
        user_metadata: { display_name: displayName },
      },
    });
  });

  app.get("/api/auth/me", async (request, reply) => {
    let user: Awaited<ReturnType<RequestAuthenticator["authenticate"]>>;
    try {
      user = await options.auth.authenticate(request);
    } catch (error) {
      request.log.error({ err: error }, "auth/me verification error");
      // Transient auth infrastructure failure — keep it distinct from 401 so
      // clients don't wipe the locally stored token.
      return reply.code(503).send({
        error: {
          code: "auth_unavailable",
          message: "认证服务暂时不可用，请稍后重试",
        },
      });
    }
    if (!user) {
      return reply.code(401).send({
        error: { code: "unauthorized", message: "未登录或登录已过期" },
      });
    }
    return reply.code(200).send({
      user: {
        id: user.id,
        email: user.email,
        user_metadata: user.userMetadata,
      },
    });
  });

  app.post("/api/auth/logout", async (_request, reply) => {
    return reply.code(200).send({ ok: true });
  });
}
