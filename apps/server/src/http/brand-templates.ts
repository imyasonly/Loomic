import type { FastifyInstance } from "fastify";
import { redeemPromoCodeRequestSchema } from "@loomic/shared";

import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import type { AdminSupabaseClient } from "../supabase/admin.js";
import type { RequestAuthenticator } from "../supabase/user.js";
import { mapBrandTemplateRow } from "./admin/content-skills-templates.js";

/**
 * User-facing endpoints backed by ops-managed data:
 *  - GET  /api/brand-templates           (list active official brand kit templates)
 *  - POST /api/brand-templates/:id/clone (clone an official template into user's own Brand Kits)
 *  - POST /api/credits/redeem-promo      (redeem an ops-issued promo code)
 */
export async function registerBrandTemplateAndPromoRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    getAdminClient: () => AdminSupabaseClient;
    viewerService: ViewerService;
  },
) {
  app.get("/api/brand-templates", async (request, reply) => {
    const user = await options.auth.authenticate(request);
    if (!user) {
      return reply.code(401).send({
        error: { code: "unauthorized", message: "Missing or invalid bearer token." },
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const { data, error } = await db
      .from("brand_kit_templates")
      .select("*")
      .eq("is_active", true)
      .order("is_featured", { ascending: false })
      .order("sort_order", { ascending: true });

    if (error) {
      return reply
        .code(500)
        .send({ error: { code: "templates_query_failed", message: error.message } });
    }

    return reply.code(200).send({
      templates: (data ?? []).map(mapBrandTemplateRow),
    });
  });

  app.post<{ Params: { id: string } }>(
    "/api/brand-templates/:id/clone",
    async (request, reply) => {
      const user = await options.auth.authenticate(request);
      if (!user) {
        return reply.code(401).send({
          error: { code: "unauthorized", message: "Missing or invalid bearer token." },
        });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = options.getAdminClient() as any;
      const { data: tpl, error: tplErr } = await db
        .from("brand_kit_templates")
        .select("*")
        .eq("id", request.params.id)
        .eq("is_active", true)
        .maybeSingle();

      if (tplErr || !tpl) {
        return reply.code(404).send({
          error: { code: "brand_template_not_found", message: "Brand template not found." },
        });
      }

      // Create user's own brand_kit from template
      const { data: kit, error: kitErr } = await db
        .from("brand_kits")
        .insert({
          user_id: user.id,
          name: tpl.name,
          guidance_text: tpl.guidance_text ?? null,
          cover_url: tpl.cover_url ?? null,
          is_default: false,
        })
        .select("*")
        .single();

      if (kitErr || !kit) {
        return reply.code(500).send({
          error: {
            code: "brand_kit_create_failed",
            message: kitErr?.message ?? "Failed to clone template.",
          },
        });
      }

      const assets = Array.isArray(tpl.assets) ? tpl.assets : [];
      if (assets.length > 0) {
        const assetRows = assets.map(
          (a: Record<string, unknown>, idx: number) => ({
            kit_id: kit.id,
            asset_type: a.assetType ?? "color",
            display_name: a.displayName ?? "",
            role: a.role ?? null,
            sort_order: idx,
            text_content: a.textContent ?? null,
            file_url: a.fileUrl ?? null,
            metadata: a.metadata ?? {},
          }),
        );
        await db.from("brand_kit_assets").insert(assetRows);
      }

      // Increment usage_count
      await db
        .from("brand_kit_templates")
        .update({ usage_count: Number(tpl.usage_count ?? 0) + 1 })
        .eq("id", tpl.id);

      return reply.code(201).send({ kit });
    },
  );

  app.post("/api/credits/redeem-promo", async (request, reply) => {
    const user = await options.auth.authenticate(request);
    if (!user) {
      return reply.code(401).send({
        error: { code: "unauthorized", message: "Missing or invalid bearer token." },
      });
    }

    const parsed = redeemPromoCodeRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: { code: "validation_error", message: parsed.error.message } });
    }

    const viewer = await options.viewerService.ensureViewer(user);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = options.getAdminClient() as any;
    const { data, error } = await db.rpc("redeem_promo_code", {
      p_workspace_id: viewer.workspace.id,
      p_user_id: user.id,
      p_code: parsed.data.code,
    });

    if (error) {
      const msg = error.message || "Promo code redemption failed.";
      return reply.code(400).send({
        error: { code: "promo_redeem_failed", message: msg },
      });
    }

    const row = Array.isArray(data) ? data[0] : data;
    return reply.code(200).send({
      ok: true,
      creditsGranted: Number(row?.credits_granted ?? 0),
      newBalance: Number(row?.new_balance ?? 0),
    });
  });
}
