// @credits-system — Viewer endpoint: auto-claims daily credits, returns balance and plan info
import type { FastifyInstance, FastifyReply } from "fastify";

import {
  PLAN_CONFIGS,
  applicationErrorResponseSchema,
  globalAnnouncementSchema,
  profileUpdateRequestSchema,
  profileUpdateResponseSchema,
  unauthenticatedErrorResponseSchema,
  viewerResponseSchema,
  type AdminPermission,
  type GlobalAnnouncement,
  type PlatformRole,
  type SubscriptionPlan,
} from "@loomic/shared";

import { resolveUserPlatformRole } from "../features/admin/admin-auth.js";
import {
  BootstrapError,
  type ViewerService,
} from "../features/bootstrap/ensure-user-foundation.js";
import type { CreditService } from "../features/credits/credit-service.js";
import type { AdminSupabaseClient } from "../supabase/admin.js";
import type {
  RequestAuthenticator,
  UserSupabaseClient,
} from "../supabase/user.js";

export async function registerViewerRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    bootstrapAdminEmails?: readonly string[] | undefined;
    createUserClient: (accessToken: string) => UserSupabaseClient;
    creditService?: CreditService;
    getAdminClient?: () => AdminSupabaseClient;
    viewerService: ViewerService;
  },
) {
  app.get("/api/viewer", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);

      if (!user) {
        return reply.code(401).send(
          unauthenticatedErrorResponseSchema.parse({
            error: {
              code: "unauthorized",
              message: "Missing or invalid bearer token.",
            },
          }),
        );
      }

      const viewer = await options.viewerService.ensureViewer(user);

      // @credits-system: Auto-claim daily credits on login + attach credits info
      let credits: Record<string, unknown> | undefined;
      if (options.creditService) {
        try {
          // Auto-claim daily credits for free users on each viewer request
          // (idempotent — claim_daily_credits is a no-op if already claimed today)
          const balance = await options.creditService.getBalance(
            viewer.workspace.id,
          );
          if (balance.plan === "free" && !balance.dailyClaimed) {
            await options.creditService.claimDailyCredits(viewer.workspace.id);
          }

          // Re-fetch balance after potential claim
          const updatedBalance = await options.creditService.getBalance(
            viewer.workspace.id,
          );
          const config = PLAN_CONFIGS[updatedBalance.plan as SubscriptionPlan];
          credits = {
            balance: updatedBalance.balance,
            plan: updatedBalance.plan,
            dailyClaimed: updatedBalance.dailyClaimed,
            limits: {
              maxConcurrentJobs: config.maxConcurrentJobs,
              maxResolution: config.maxResolution,
              monthlyCredits: config.monthlyCredits,
              dailyCredits: config.dailyCredits,
            },
          };
        } catch {
          // Credits fetch failure is non-fatal — viewer still works
        }
      }

      let platformRole: PlatformRole = "user";
      let permissions: AdminPermission[] = [];
      let announcement: GlobalAnnouncement | undefined;

      if (options.getAdminClient) {
        try {
          const adminClient = options.getAdminClient();
          const roleRes = await resolveUserPlatformRole(
            adminClient,
            user,
            options.bootstrapAdminEmails,
          );
          platformRole = roleRes.role;
          permissions = roleRes.permissions;

          // Update last_seen_at & fetch global announcement in parallel (non-fatal)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const db = adminClient as any;
          const [, annRes] = await Promise.all([
            db
              .from("profiles")
              .update({ last_seen_at: new Date().toISOString() })
              .eq("id", user.id),
            db
              .from("system_settings")
              .select("value")
              .eq("key", "global_announcement")
              .maybeSingle(),
          ]);

          if (annRes?.data?.value) {
            const parsedAnn = globalAnnouncementSchema.safeParse(annRes.data.value);
            if (parsedAnn.success) {
              announcement = parsedAnn.data;
            }
          }
        } catch {
          // Non-fatal — viewer still works even before admin migration is applied
        }
      }

      return reply.code(200).send(
        viewerResponseSchema.parse({
          ...viewer,
          credits,
          platformRole,
          permissions,
          announcement,
        }),
      );
    } catch (error) {
      return sendApplicationError(
        error,
        reply,
        "bootstrap_failed",
        "Unable to prepare viewer workspace.",
      );
    }
  });

  app.patch("/api/viewer/profile", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);

      if (!user) {
        return reply.code(401).send(
          unauthenticatedErrorResponseSchema.parse({
            error: {
              code: "unauthorized",
              message: "Missing or invalid bearer token.",
            },
          }),
        );
      }

      const payload = profileUpdateRequestSchema.parse(request.body);
      const client = options.createUserClient(user.accessToken);
      const { data, error } = await client
        .from("profiles")
        .update({ display_name: payload.displayName })
        .eq("id", user.id)
        .select("id, email, display_name, avatar_url")
        .single();

      if (error || !data) {
        return reply.code(500).send(
          applicationErrorResponseSchema.parse({
            error: {
              code: "profile_update_failed",
              message: "Unable to update profile.",
            },
          }),
        );
      }

      return reply.code(200).send(
        profileUpdateResponseSchema.parse({
          profile: {
            id: data.id,
            email: data.email ?? "",
            displayName: data.display_name ?? "",
            avatarUrl: data.avatar_url ?? null,
          },
        }),
      );
    } catch (error) {
      if (isZodError(error)) {
        return reply.code(400).send({
          issues: error.issues,
          message: "Invalid request body",
        });
      }

      return sendApplicationError(
        error,
        reply,
        "application_error",
        "Internal server error.",
      );
    }
  });
}

function isZodError(
  error: unknown,
): error is { issues: unknown[]; name: string } {
  return (
    error instanceof Error &&
    error.name === "ZodError" &&
    "issues" in error &&
    Array.isArray(error.issues)
  );
}

function sendApplicationError(
  error: unknown,
  reply: FastifyReply,
  fallbackCode: "application_error" | "bootstrap_failed",
  fallbackMessage: string,
) {
  if (error instanceof BootstrapError) {
    return reply.code(error.statusCode).send(
      applicationErrorResponseSchema.parse({
        error: {
          code: error.code,
          message: error.message,
        },
      }),
    );
  }

  return reply.code(500).send(
    applicationErrorResponseSchema.parse({
      error: {
        code: fallbackCode,
        message: fallbackMessage,
      },
    }),
  );
}
