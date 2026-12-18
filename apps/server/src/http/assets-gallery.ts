import type { FastifyInstance, FastifyReply } from "fastify";

import {
  applicationErrorResponseSchema,
  unauthenticatedErrorResponseSchema,
} from "@loomic/shared";

import type { ViewerService } from "../features/bootstrap/ensure-user-foundation.js";
import {
  UploadServiceError,
  type UploadService,
} from "../features/uploads/upload-service.js";
import type { AdminSupabaseClient } from "../supabase/admin.js";
import type {
  RequestAuthenticator,
  UserSupabaseClient,
} from "../supabase/user.js";

export type GalleryAssetItem = {
  id: string;
  assetId: string | null;
  jobId: string | null;
  mediaType: "image" | "video";
  url: string;
  mimeType: string;
  title: string;
  prompt: string;
  model: string | null;
  aspectRatio: string | null;
  quality: string | null;
  resolution: string | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  inputImages: string[];
  projectId: string | null;
  projectName: string | null;
  canvasId: string | null;
  createdAt: string;
};

export async function registerAssetsGalleryRoutes(
  app: FastifyInstance,
  options: {
    auth: RequestAuthenticator;
    createUserClient: (accessToken: string) => UserSupabaseClient;
    getAdminClient: () => AdminSupabaseClient;
    uploadService: UploadService;
    viewerService: ViewerService;
  },
) {
  // GET /api/assets/gallery — aggregated user-generated images & videos across all projects
  app.get("/api/assets/gallery", async (request, reply) => {
    try {
      const user = await options.auth.authenticate(request);
      if (!user) return sendUnauthorized(reply);

      const viewer = await options.viewerService.ensureViewer(user);
      const workspaceId = viewer.workspace.id;

      const query = request.query as {
        type?: string;
        projectId?: string;
        model?: string;
        search?: string;
        limit?: string;
      };

      const mediaFilter =
        query.type === "image" || query.type === "video" ? query.type : "all";
      const projectFilter = query.projectId?.trim() || null;
      const modelFilter = query.model?.trim() || null;
      const searchFilter = query.search?.trim().toLowerCase() || null;
      const limit = Math.min(Math.max(Number(query.limit) || 120, 1), 200);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const admin = options.getAdminClient() as any;
      const userClient = options.createUserClient(user.accessToken);

      // Fetch succeeded generation jobs, workspace projects, and generated asset_objects in parallel
      const [jobsRes, projectsRes, assetsRes] = await Promise.all([
        admin
          .from("background_jobs")
          .select(
            "id, project_id, canvas_id, job_type, payload, result, created_at, completed_at",
          )
          .eq("workspace_id", workspaceId)
          .eq("status", "succeeded")
          .in("job_type", ["image_generation", "video_generation"])
          .order("created_at", { ascending: false })
          .limit(limit),
        admin
          .from("projects")
          .select("id, name, primary_canvas_id")
          .eq("workspace_id", workspaceId),
        userClient
          .from("asset_objects")
          .select("id, bucket, object_path, mime_type, project_id, created_at")
          .eq("workspace_id", workspaceId)
          .eq("bucket", "project-assets")
          .order("created_at", { ascending: false })
          .limit(limit),
      ]);

      const projectMap = new Map<string, { name: string; primaryCanvasId: string | null }>();
      for (const proj of (projectsRes.data ?? []) as Array<{
        id: string;
        name: string;
        primary_canvas_id?: string | null;
      }>) {
        projectMap.set(proj.id, {
          name: proj.name || "未命名项目",
          primaryCanvasId: proj.primary_canvas_id ?? null,
        });
      }

      const items: GalleryAssetItem[] = [];
      const seenAssetIds = new Set<string>();
      const seenUrls = new Set<string>();

      // 1. Primary source: background_jobs (carries full generation recipe)
      for (const row of (jobsRes.data ?? []) as Array<{
        id: string;
        project_id: string | null;
        canvas_id: string | null;
        job_type: string;
        payload: Record<string, unknown> | null;
        result: Record<string, unknown> | null;
        created_at: string;
        completed_at: string | null;
      }>) {
        const result = row.result ?? {};
        const payload = row.payload ?? {};
        const url =
          typeof result.signed_url === "string" && result.signed_url
            ? result.signed_url
            : typeof result.url === "string" && result.url
              ? result.url
              : null;
        if (!url) continue;

        const assetId =
          typeof result.asset_id === "string" && result.asset_id
            ? result.asset_id
            : null;
        const mediaType: "image" | "video" =
          row.job_type === "video_generation" ? "video" : "image";
        const prompt = typeof payload.prompt === "string" ? payload.prompt : "";
        const title =
          (typeof payload.title === "string" && payload.title.trim()) ||
          prompt.slice(0, 48) ||
          (mediaType === "video" ? "AI 视频作品" : "AI 图片作品");

        const projInfo = row.project_id ? projectMap.get(row.project_id) : undefined;
        const rawInputImages = Array.isArray(payload.input_images)
          ? payload.input_images.filter((v): v is string => typeof v === "string")
          : [];

        if (assetId) seenAssetIds.add(assetId);
        seenUrls.add(url);

        items.push({
          id: assetId ?? row.id,
          assetId,
          jobId: row.id,
          mediaType,
          url,
          mimeType:
            typeof result.mime_type === "string"
              ? result.mime_type
              : mediaType === "video"
                ? "video/mp4"
                : "image/png",
          title,
          prompt,
          model: typeof payload.model === "string" ? payload.model : null,
          aspectRatio:
            typeof payload.aspect_ratio === "string" ? payload.aspect_ratio : null,
          quality: typeof payload.quality === "string" ? payload.quality : null,
          resolution:
            typeof payload.resolution === "string" ? payload.resolution : null,
          durationSeconds:
            typeof result.duration_seconds === "number"
              ? result.duration_seconds
              : typeof payload.duration === "number"
                ? payload.duration
                : null,
          width: typeof result.width === "number" ? result.width : null,
          height: typeof result.height === "number" ? result.height : null,
          inputImages: rawInputImages,
          projectId: row.project_id,
          projectName: projInfo?.name ?? null,
          canvasId: row.canvas_id ?? projInfo?.primaryCanvasId ?? null,
          createdAt: row.completed_at ?? row.created_at,
        });
      }

      // 2. Secondary source: direct-generated asset_objects not recorded via background_jobs
      for (const asset of (assetsRes.data ?? []) as Array<{
        id: string;
        bucket: string;
        object_path: string;
        mime_type: string;
        project_id: string | null;
        created_at: string;
      }>) {
        if (seenAssetIds.has(asset.id)) continue;
        // Include only generated assets (skip thumbnails, avatars, user seed uploads)
        const path = asset.object_path || "";
        const isGenerated =
          path.includes("/generated/") || path.includes("/gen-") || path.includes("-gen-");
        if (!isGenerated) continue;

        const isVideo = asset.mime_type?.startsWith("video/");
        const isImage = asset.mime_type?.startsWith("image/");
        if (!isVideo && !isImage) continue;

        const { data: pubData } = admin.storage
          .from(asset.bucket)
          .getPublicUrl(path);
        const url = pubData?.publicUrl;
        if (!url || seenUrls.has(url)) continue;

        seenAssetIds.add(asset.id);
        seenUrls.add(url);

        const projInfo = asset.project_id
          ? projectMap.get(asset.project_id)
          : undefined;
        const fileName = path.split("/").pop() ?? "生成作品";

        items.push({
          id: asset.id,
          assetId: asset.id,
          jobId: null,
          mediaType: isVideo ? "video" : "image",
          url,
          mimeType: asset.mime_type,
          title: fileName.replace(/^(\d+-)?gen-/, "").replace(/-\d+\.[a-z0-9]+$/i, "") || (isVideo ? "AI 视频作品" : "AI 图片作品"),
          prompt: "",
          model: null,
          aspectRatio: null,
          quality: null,
          resolution: null,
          durationSeconds: null,
          width: null,
          height: null,
          inputImages: [],
          projectId: asset.project_id,
          projectName: projInfo?.name ?? null,
          canvasId: projInfo?.primaryCanvasId ?? null,
          createdAt: asset.created_at,
        });
      }

      // Sort merged items newest-first
      items.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

      // Collect filter facets before applying filters
      const projects = Array.from(projectMap.entries()).map(([id, info]) => ({
        id,
        name: info.name,
      }));
      const models = Array.from(
        new Set(items.map((item) => item.model).filter((m): m is string => Boolean(m))),
      ).sort();

      // Apply user filters
      const filtered = items.filter((item) => {
        if (mediaFilter !== "all" && item.mediaType !== mediaFilter) return false;
        if (projectFilter && item.projectId !== projectFilter) return false;
        if (modelFilter && item.model !== modelFilter) return false;
        if (searchFilter) {
          const hay = [
            item.title,
            item.prompt,
            item.model ?? "",
            item.projectName ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(searchFilter)) return false;
        }
        return true;
      });

      const counts = {
        total: items.length,
        images: items.filter((i) => i.mediaType === "image").length,
        videos: items.filter((i) => i.mediaType === "video").length,
      };

      return reply.code(200).send({
        items: filtered.slice(0, limit),
        counts,
        facets: {
          projects,
          models,
        },
      });
    } catch (error) {
      console.error("[assets-gallery] Failed to list gallery assets:", error);
      return reply.code(500).send(
        applicationErrorResponseSchema.parse({
          error: {
            code: "application_error",
            message: "Failed to load gallery assets.",
          },
        }),
      );
    }
  });

  // DELETE /api/assets/gallery/:assetId — delete an asset object
  app.delete<{ Params: { assetId: string } }>(
    "/api/assets/gallery/:assetId",
    async (request, reply) => {
      try {
        const user = await options.auth.authenticate(request);
        if (!user) return sendUnauthorized(reply);

        await options.uploadService.deleteAsset(user, request.params.assetId);
        return reply.code(200).send({ ok: true });
      } catch (error) {
        if (error instanceof UploadServiceError) {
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
              code: "application_error",
              message: "Failed to delete asset.",
            },
          }),
        );
      }
    },
  );
}

function sendUnauthorized(reply: FastifyReply) {
  return reply.code(401).send(
    unauthenticatedErrorResponseSchema.parse({
      error: {
        code: "unauthorized",
        message: "Missing or invalid bearer token.",
      },
    }),
  );
}
